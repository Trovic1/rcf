package com.trovic.phonecleaner;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.AppOpsManager;
import android.app.usage.StorageStats;
import android.app.usage.StorageStatsManager;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.StatFs;
import android.os.storage.StorageManager;
import android.provider.Settings;
import android.text.TextUtils;
import android.text.format.DateFormat;
import android.text.format.Formatter;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.MimeTypeMap;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.RandomAccessFile;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * One screen: scans shared storage on open, lists the biggest files (all / videos / Telegram / hidden / ...),
 * a folder browser sorted by size, duplicate files and per-app storage. Selected files are deleted for good.
 */
public class MainActivity extends Activity {

    // ---- model -------------------------------------------------------------------------------------------

    static final int F_HIDDEN = 1, F_TELEGRAM = 2, F_WHATSAPP = 4, F_DOWNLOAD = 8;
    static final int F_INHERITED = F_HIDDEN | F_TELEGRAM | F_WHATSAPP | F_DOWNLOAD;
    static final int F_VIDEO = 16, F_IMAGE = 32, F_AUDIO = 64, F_PACK = 128, F_DUP = 256;

    static final int V_ALL = 0, V_VIDEO = 1, V_TELEGRAM = 2, V_WHATSAPP = 3, V_DOWNLOAD = 4, V_HIDDEN = 5,
            V_IMAGE = 6, V_AUDIO = 7, V_PACK = 8, V_DUP = 9, V_FOLDERS = 10, V_APPS = 11;
    static final String[] VIEW_NAMES = {"Biggest files", "Videos", "Telegram", "WhatsApp", "Downloads", "Hidden",
            "Photos", "Audio", "Installers & zips", "Duplicates", "Folders", "Apps"};
    static final int[] VIEW_FLAG = {0, F_VIDEO, F_TELEGRAM, F_WHATSAPP, F_DOWNLOAD, F_HIDDEN,
            F_IMAGE, F_AUDIO, F_PACK, F_DUP, 0, 0};

    static final int MAX_ROWS = 1000;
    static final long DUP_MIN_SIZE = 1 << 20;

    static final List<String> VIDEO = Arrays.asList("mp4", "mkv", "avi", "mov", "webm", "3gp", "m4v", "ts", "flv", "wmv", "mpg", "mpeg");
    static final List<String> IMAGE = Arrays.asList("jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "bmp", "dng");
    static final List<String> AUDIO = Arrays.asList("mp3", "m4a", "aac", "ogg", "opus", "wav", "flac", "amr", "wma");
    static final List<String> PACK = Arrays.asList("apk", "xapk", "apks", "apkm", "zip", "rar", "7z", "tar", "gz", "iso", "obb");

    /** A file or folder. Folders have kids (sorted biggest first) and size = everything inside. */
    static final class Node {
        final String name;
        final Node parent;
        final long modified;
        long size;
        int flags;
        Node[] kids;
        Node dupOf;
        boolean gone;

        Node(String name, Node parent, long modified) {
            this.name = name;
            this.parent = parent;
            this.modified = modified;
        }

        boolean isDir() {
            return kids != null;
        }

        String path() {
            return parent == null ? name : parent.path() + "/" + name;
        }
    }

    static final class AppRow {
        String label, pkg;
        long app, data, cache;
        Drawable icon;

        long total() {
            return app + data + cache;
        }
    }

    // ---- state -------------------------------------------------------------------------------------------

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newCachedThreadPool();
    private volatile int generation;
    private volatile int scannedCount;
    private boolean scanning, scanned;
    private Node[] roots = new Node[0];
    private Node top;      // virtual parent of the storage roots (only shown when there is an SD card too)
    private Node folder;   // where the Folders view is
    private ArrayList<Node> files = new ArrayList<>();
    private final long[] totals = new long[VIEW_NAMES.length];
    private final LinkedHashSet<Node> selected = new LinkedHashSet<>();
    private final ArrayList<Object> rows = new ArrayList<>();
    private ArrayList<AppRow> apps;
    private boolean appsLoading;
    private int view = V_ALL;

    // ---- views -------------------------------------------------------------------------------------------

    static final int BG = 0xFF0F1419, CARD = 0xFF1A222B, TEXT = 0xFFE8EEF2, SUB = 0xFF8FA0AE,
            ACCENT = 0xFF3DDC97, RED = 0xFFE5484D;

    private TextView storageText, statusText, hint, emptyText, panelText, clearSel;
    private ProgressBar storageBar;
    private final TextView[] chips = new TextView[VIEW_NAMES.length];
    private ListView list;
    private LinearLayout panel, bar;
    private Button panelButton, deleteButton;
    private Runnable panelAction;
    private final RowAdapter adapter = new RowAdapter();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.VERTICAL);
        head.setPadding(dp(16), dp(14), dp(16), dp(8));
        LinearLayout titleRow = new LinearLayout(this);
        titleRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = text("Phone Cleaner", 22, TEXT);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        titleRow.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        TextView rescan = text("Rescan", 14, ACCENT);
        rescan.setPadding(dp(14), dp(8), dp(14), dp(8));
        rescan.setBackground(round(CARD, 20));
        rescan.setOnClickListener(v -> {
            if (hasStorage()) startScan();
        });
        titleRow.addView(rescan);
        head.addView(titleRow);
        storageText = text("", 14, TEXT);
        storageText.setPadding(0, dp(8), 0, dp(6));
        head.addView(storageText);
        storageBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        storageBar.setMax(1000);
        head.addView(storageBar, new LinearLayout.LayoutParams(-1, dp(6)));
        statusText = text("", 13, SUB);
        statusText.setPadding(0, dp(6), 0, 0);
        head.addView(statusText);
        root.addView(head);

        HorizontalScrollView scroll = new HorizontalScrollView(this);
        scroll.setHorizontalScrollBarEnabled(false);
        LinearLayout chipRow = new LinearLayout(this);
        chipRow.setPadding(dp(12), dp(4), dp(12), dp(8));
        for (int i = 0; i < chips.length; i++) {
            final int v = i;
            TextView c = text(VIEW_NAMES[i], 14, TEXT);
            c.setPadding(dp(14), dp(8), dp(14), dp(8));
            c.setOnClickListener(x -> {
                view = v;
                if (v == V_APPS && hasUsageAccess()) loadApps();
                rebuild();
                list.setSelection(0);
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
            lp.setMargins(dp(4), 0, dp(4), 0);
            chipRow.addView(c, lp);
            chips[i] = c;
        }
        scroll.addView(chipRow);
        root.addView(scroll);

        hint = text("", 13, SUB);
        hint.setPadding(dp(16), dp(2), dp(16), dp(8));
        root.addView(hint);

        FrameLayout body = new FrameLayout(this);
        list = new ListView(this);
        list.setDivider(new ColorDrawable(CARD));
        list.setDividerHeight(dp(1));
        list.setAdapter(adapter);
        list.setOnItemClickListener((p, v, pos, id) -> onRowClick(rows.get(pos)));
        body.addView(list, new FrameLayout.LayoutParams(-1, -1));
        emptyText = text("", 15, SUB);
        emptyText.setGravity(Gravity.CENTER);
        emptyText.setPadding(dp(32), dp(32), dp(32), dp(32));
        body.addView(emptyText, new FrameLayout.LayoutParams(-1, -1));
        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setPadding(dp(28), dp(28), dp(28), dp(28));
        panel.setBackgroundColor(BG);
        panelText = text("", 16, TEXT);
        panelText.setGravity(Gravity.CENTER);
        panelText.setLineSpacing(dp(3), 1);
        panel.addView(panelText);
        panelButton = new Button(this);
        panelButton.setAllCaps(false);
        panelButton.setTextColor(BG);
        panelButton.setTextSize(16);
        panelButton.setBackground(round(ACCENT, 26));
        panelButton.setPadding(dp(24), dp(12), dp(24), dp(12));
        panelButton.setOnClickListener(v -> {
            if (panelAction != null) panelAction.run();
        });
        LinearLayout.LayoutParams pb = new LinearLayout.LayoutParams(-2, -2);
        pb.topMargin = dp(20);
        panel.addView(panelButton, pb);
        body.addView(panel, new FrameLayout.LayoutParams(-1, -1));
        root.addView(body, new LinearLayout.LayoutParams(-1, 0, 1));

        bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(12), dp(10), dp(12), dp(10));
        bar.setBackgroundColor(CARD);
        clearSel = text("Clear", 15, SUB);
        clearSel.setPadding(dp(12), dp(12), dp(16), dp(12));
        clearSel.setOnClickListener(v -> {
            selected.clear();
            adapter.notifyDataSetChanged();
            updateBar();
        });
        bar.addView(clearSel);
        deleteButton = new Button(this);
        deleteButton.setAllCaps(false);
        deleteButton.setTextColor(0xFFFFFFFF);
        deleteButton.setTextSize(16);
        deleteButton.setTypeface(Typeface.DEFAULT_BOLD);
        deleteButton.setBackground(round(RED, 26));
        deleteButton.setOnClickListener(v -> confirmDelete());
        bar.addView(deleteButton, new LinearLayout.LayoutParams(0, dp(52), 1));
        root.addView(bar);

        setContentView(root);
        rebuild();
    }

    @Override
    protected void onResume() {
        super.onResume();
        updateStorage();
        if (hasStorage() && !scanned && !scanning) startScan();
        if (view == V_APPS && hasUsageAccess()) loadApps();
        rebuild();
    }

    @Override
    public void onBackPressed() {
        if (view == V_FOLDERS && folder != null && parentOf(folder) != null) {
            folder = parentOf(folder);
            rebuild();
            return;
        }
        if (!selected.isEmpty()) {
            selected.clear();
            adapter.notifyDataSetChanged();
            updateBar();
            return;
        }
        super.onBackPressed();
    }

    // ---- permissions -------------------------------------------------------------------------------------

    private boolean hasStorage() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private void askStorage() {
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
            }
        } else {
            requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE,
                    Manifest.permission.WRITE_EXTERNAL_STORAGE}, 1);
        }
    }

    @SuppressWarnings("deprecation")
    private boolean hasUsageAccess() {
        AppOpsManager ops = getSystemService(AppOpsManager.class);
        return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getPackageName())
                == AppOpsManager.MODE_ALLOWED;
    }

    private void askUsageAccess() {
        try {
            startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
        }
    }

    // ---- scanning ----------------------------------------------------------------------------------------

    private List<File> storageRoots() {
        LinkedHashSet<String> paths = new LinkedHashSet<>();
        paths.add(Environment.getExternalStorageDirectory().getAbsolutePath());
        for (File d : getExternalFilesDirs(null)) { // SD card, if any
            if (d == null) continue;
            String p = d.getAbsolutePath();
            int i = p.indexOf("/Android/data/");
            if (i > 0) paths.add(p.substring(0, i));
        }
        ArrayList<File> out = new ArrayList<>();
        for (String p : paths) out.add(new File(p));
        return out;
    }

    private void startScan() {
        final int gen = ++generation;
        scanning = true;
        scannedCount = 0;
        selected.clear();
        files = new ArrayList<>();
        roots = new Node[0];
        folder = null;
        Arrays.fill(totals, 0);
        rebuild();
        tick(gen);
        final List<File> dirs = storageRoots();
        io.execute(() -> {
            final ArrayList<Node> found = new ArrayList<>();
            final ArrayList<Node> rs = new ArrayList<>();
            for (File d : dirs) rs.add(scanDir(d, null, d.getAbsolutePath(), 0, found, gen));
            Collections.sort(found, (a, b) -> Long.compare(b.size, a.size));
            ui.post(() -> {
                if (gen != generation) return;
                scanning = false;
                scanned = true;
                roots = rs.toArray(new Node[0]);
                top = new Node("All storage", null, 0);
                top.kids = roots;
                files = found;
                computeTotals();
                updateStorage();
                rebuild();
                findDuplicates(gen, found);
                if (hasUsageAccess()) loadApps();
            });
        });
    }

    /** Progress line while the scan runs. */
    private void tick(final int gen) {
        if (gen != generation || !scanning) return;
        statusText.setText("Scanning… " + String.format(Locale.US, "%,d", scannedCount) + " files");
        ui.postDelayed(() -> tick(gen), 250);
    }

    private Node scanDir(File dir, Node parent, String name, int inherited, ArrayList<Node> out, int gen) {
        Node n = new Node(name, parent, dir.lastModified());
        n.flags = inherited | (parent == null ? 0 : folderFlags(name));
        File[] entries = gen == generation ? dir.listFiles() : null;
        if (entries == null) { // unreadable (Android/data on Android 11+) or scan replaced
            n.kids = new Node[0];
            return n;
        }
        Node[] kids = new Node[entries.length];
        int count = 0;
        for (File f : entries) {
            Node k;
            if (f.isDirectory()) {
                k = scanDir(f, n, f.getName(), n.flags & F_INHERITED, out, gen);
            } else {
                k = new Node(f.getName(), n, f.lastModified());
                k.size = f.length();
                k.flags = (n.flags & F_INHERITED) | fileFlags(k.name);
                out.add(k);
                scannedCount++;
            }
            n.size += k.size;
            kids[count++] = k;
        }
        Arrays.sort(kids, (a, b) -> Long.compare(b.size, a.size));
        n.kids = kids;
        return n;
    }

    static int folderFlags(String name) {
        String l = name.toLowerCase(Locale.ROOT);
        int f = 0;
        if (l.startsWith(".")) f |= F_HIDDEN;
        if (l.contains("telegram")) f |= F_TELEGRAM;
        if (l.contains("whatsapp")) f |= F_WHATSAPP;
        if (l.equals("download") || l.equals("downloads")) f |= F_DOWNLOAD;
        return f;
    }

    static int fileFlags(String name) {
        int f = name.startsWith(".") ? F_HIDDEN : 0;
        int dot = name.lastIndexOf('.');
        if (dot <= 0) return f;
        String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        if (VIDEO.contains(ext)) f |= F_VIDEO;
        else if (IMAGE.contains(ext)) f |= F_IMAGE;
        else if (AUDIO.contains(ext)) f |= F_AUDIO;
        else if (PACK.contains(ext)) f |= F_PACK;
        return f;
    }

    private void computeTotals() {
        long appsTotal = totals[V_APPS];
        Arrays.fill(totals, 0);
        totals[V_APPS] = appsTotal;
        for (Node n : files) {
            totals[V_ALL] += n.size;
            for (int v = 1; v <= V_DUP; v++) if ((n.flags & VIEW_FLAG[v]) != 0) totals[v] += n.size;
        }
    }

    // ---- duplicates --------------------------------------------------------------------------------------

    /** Same size and same sampled content = a copy. The oldest of each group counts as the original. */
    private void findDuplicates(final int gen, final ArrayList<Node> sorted) {
        io.execute(() -> {
            final ArrayList<Node[]> pairs = new ArrayList<>();
            int n = sorted.size(), i = 0;
            while (i < n && gen == generation) {
                long size = sorted.get(i).size;
                if (size < DUP_MIN_SIZE) break;
                int j = i + 1;
                while (j < n && sorted.get(j).size == size) j++;
                if (j - i >= 2) {
                    HashMap<String, ArrayList<Node>> groups = new HashMap<>();
                    for (int k = i; k < j; k++) {
                        String sig = signature(new File(sorted.get(k).path()), size);
                        if (sig == null) continue;
                        ArrayList<Node> g = groups.get(sig);
                        if (g == null) groups.put(sig, g = new ArrayList<>());
                        g.add(sorted.get(k));
                    }
                    for (ArrayList<Node> g : groups.values()) {
                        if (g.size() < 2) continue;
                        Collections.sort(g, (a, b) -> Long.compare(a.modified, b.modified));
                        for (int k = 1; k < g.size(); k++) pairs.add(new Node[]{g.get(k), g.get(0)});
                    }
                }
                i = j;
            }
            ui.post(() -> {
                if (gen != generation) return;
                for (Node[] p : pairs) {
                    if (p[0].gone || p[1].gone) continue;
                    p[0].flags |= F_DUP;
                    p[0].dupOf = p[1];
                }
                computeTotals();
                rebuild();
            });
        });
    }

    /** Hash of the start, middle and end of the file: fast even for multi-GB videos. */
    static String signature(File f, long size) {
        final int chunk = 128 * 1024;
        try (RandomAccessFile in = new RandomAccessFile(f, "r")) {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] buf = new byte[chunk];
            long[] offsets = {0, Math.max(0, size / 2 - chunk / 2), Math.max(0, size - chunk)};
            for (long off : offsets) {
                in.seek(off);
                int read = 0;
                while (read < chunk) {
                    int r = in.read(buf, read, chunk - read);
                    if (r < 0) break;
                    read += r;
                }
                md.update(buf, 0, read);
            }
            StringBuilder sb = new StringBuilder();
            for (byte b : md.digest()) sb.append(Integer.toHexString((b & 0xFF) | 0x100), 1, 3);
            return sb.toString();
        } catch (Exception e) {
            return null;
        }
    }

    // ---- apps --------------------------------------------------------------------------------------------

    private void loadApps() {
        if (appsLoading) return;
        appsLoading = true;
        io.execute(() -> {
            final ArrayList<AppRow> out = new ArrayList<>();
            PackageManager pm = getPackageManager();
            StorageStatsManager ssm = getSystemService(StorageStatsManager.class);
            for (ApplicationInfo ai : pm.getInstalledApplications(0)) {
                try {
                    StorageStats st = ssm.queryStatsForPackage(StorageManager.UUID_DEFAULT, ai.packageName,
                            Process.myUserHandle());
                    AppRow r = new AppRow();
                    r.pkg = ai.packageName;
                    r.label = String.valueOf(pm.getApplicationLabel(ai));
                    r.app = st.getAppBytes();
                    r.cache = st.getCacheBytes();
                    r.data = Math.max(0, st.getDataBytes() - r.cache);
                    if (r.total() <= 0) continue;
                    r.icon = pm.getApplicationIcon(ai);
                    out.add(r);
                } catch (Exception ignored) {
                    // no usage access, or the app was removed meanwhile
                }
            }
            Collections.sort(out, (a, b) -> Long.compare(b.total(), a.total()));
            ui.post(() -> {
                appsLoading = false;
                apps = out;
                long sum = 0;
                for (AppRow r : out) sum += r.total();
                totals[V_APPS] = sum;
                rebuild();
            });
        });
    }

    // ---- list --------------------------------------------------------------------------------------------

    private Node parentOf(Node n) {
        if (n == top) return null;
        if (n.parent != null) return n.parent;
        return roots.length > 1 ? top : null;
    }

    private void rebuild() {
        rows.clear();
        String panelMsg = null, panelBtn = null, hintMsg = "", empty = "Nothing here.";
        panelAction = null;
        if (view == V_APPS) {
            hintMsg = "Tap an app to open its Android storage page: clear cache, clear data or uninstall there. "
                    + "Android does not let one app delete another app's private data.";
            if (!hasUsageAccess()) {
                panelMsg = "To show how much space each app uses (Telegram's cache, WhatsApp, games), allow "
                        + "\"Usage access\" for Phone Cleaner on the next screen.";
                panelBtn = "Allow usage access";
                panelAction = this::askUsageAccess;
            } else if (apps == null) {
                empty = "Measuring apps…";
            } else {
                rows.addAll(apps);
            }
        } else if (!hasStorage()) {
            panelMsg = "To find what is filling your phone, Phone Cleaner needs to see all your files.\n\n"
                    + "Tap the button, switch on \"Allow access to manage all files\", then come back.";
            panelBtn = "Allow access to all files";
            panelAction = this::askStorage;
        } else if (scanning) {
            empty = "Scanning your phone…";
        } else if (view == V_FOLDERS) {
            while (folder != null && folder.gone) folder = parentOf(folder);
            if (folder == null) folder = roots.length == 1 ? roots[0] : top;
            if (folder != null) {
                Collections.addAll(rows, folder.kids);
                hintMsg = (folder == top ? "All storage" : folder.path())
                        + (parentOf(folder) != null ? "\nPress Back to go up." : "")
                        + "\nTap a folder to open it. Tick it to delete the whole folder.";
            }
        } else {
            int flag = VIEW_FLAG[view];
            for (Node n : files) {
                if (flag != 0 && (n.flags & flag) == 0) continue;
                rows.add(n);
                if (rows.size() >= MAX_ROWS) break;
            }
            if (view == V_DUP) {
                hintMsg = "Extra copies of files you already have. The oldest copy of each is kept off this list.";
            } else if (view == V_TELEGRAM) {
                hintMsg = "Files Telegram saved where other apps can see them. Android hides Telegram's own cache: "
                        + "see the Apps tab, or in Telegram open Settings → Data and Storage → Storage Usage → Clear cache.";
            } else if (view == V_HIDDEN) {
                hintMsg = "Files and folders whose names start with a dot. Some belong to apps: delete what you recognise.";
            } else {
                hintMsg = "Tick files, then Delete. \"View\" opens a file first.";
            }
        }
        adapter.notifyDataSetChanged();
        hint.setText(hintMsg);
        hint.setVisibility(hintMsg.isEmpty() || panelMsg != null ? View.GONE : View.VISIBLE);
        panel.setVisibility(panelMsg != null ? View.VISIBLE : View.GONE);
        if (panelMsg != null) {
            panelText.setText(panelMsg);
            panelButton.setText(panelBtn);
        }
        emptyText.setText(empty);
        emptyText.setVisibility(rows.isEmpty() && panelMsg == null ? View.VISIBLE : View.GONE);
        for (int i = 0; i < chips.length; i++) {
            boolean on = i == view;
            boolean showTotal = totals[i] > 0 && i != V_FOLDERS;
            chips[i].setText(VIEW_NAMES[i] + (showTotal ? "  " + size(totals[i]) : ""));
            chips[i].setTextColor(on ? BG : TEXT);
            chips[i].setBackground(round(on ? ACCENT : CARD, 20));
        }
        if (!scanning) {
            statusText.setText(scanned
                    ? String.format(Locale.US, "%,d", files.size()) + " files using " + size(totals[V_ALL])
                    + ". The rest is apps and system: see Apps."
                    : "");
        }
        updateBar();
    }

    private void updateStorage() {
        try {
            StatFs fs = new StatFs(Environment.getDataDirectory().getPath());
            long total = fs.getTotalBytes(), free = fs.getAvailableBytes();
            storageText.setText(size(total - free) + " used of " + size(total) + "  ·  " + size(free) + " free");
            storageBar.setProgress((int) ((total - free) * 1000 / Math.max(1, total)));
        } catch (Exception ignored) {
        }
    }

    private void onRowClick(Object row) {
        if (row instanceof AppRow) {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + ((AppRow) row).pkg)));
            } catch (Exception e) {
                toast("Could not open that app's settings");
            }
            return;
        }
        Node n = (Node) row;
        if (n.isDir()) {
            folder = n;
            rebuild();
            list.setSelection(0);
        } else {
            toggle(n);
        }
    }

    private void toggle(Node n) {
        if (n.parent == null) return; // a whole storage volume
        if (!selected.remove(n)) selected.add(n);
        adapter.notifyDataSetChanged();
        updateBar();
    }

    private void openFile(Node n) {
        try {
            File f = new File(n.path());
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
            int dot = n.name.lastIndexOf('.');
            String mime = dot < 0 ? null : MimeTypeMap.getSingleton()
                    .getMimeTypeFromExtension(n.name.substring(dot + 1).toLowerCase(Locale.ROOT));
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, mime == null ? "*/*" : mime);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(i);
        } catch (Exception e) {
            toast("No app on this phone can open that file");
        }
    }

    /** Selected items, without the ones already inside a selected folder (so sizes are not counted twice). */
    private ArrayList<Node> targets() {
        ArrayList<Node> out = new ArrayList<>();
        outer:
        for (Node n : selected) {
            if (n.gone) continue;
            for (Node p = n.parent; p != null; p = p.parent) if (selected.contains(p)) continue outer;
            out.add(n);
        }
        return out;
    }

    private void updateBar() {
        ArrayList<Node> t = targets();
        bar.setVisibility(t.isEmpty() ? View.GONE : View.VISIBLE);
        long sum = 0;
        for (Node n : t) sum += n.size;
        deleteButton.setText("Delete " + t.size() + (t.size() == 1 ? " item" : " items") + "  ·  " + size(sum));
    }

    // ---- deleting ----------------------------------------------------------------------------------------

    private void confirmDelete() {
        final ArrayList<Node> t = targets();
        if (t.isEmpty()) return;
        long sum = 0;
        StringBuilder names = new StringBuilder();
        for (int i = 0; i < t.size(); i++) {
            sum += t.get(i).size;
            if (i < 6) names.append("\n• ").append(t.get(i).name).append(t.get(i).isDir() ? " (whole folder)" : "");
        }
        if (t.size() > 6) names.append("\n…and ").append(t.size() - 6).append(" more");
        new AlertDialog.Builder(this)
                .setTitle("Delete " + size(sum) + " for good?")
                .setMessage("These do not go to a recycle bin. They cannot be brought back.\n" + names)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Delete", (d, w) -> delete(t))
                .show();
    }

    private void delete(final ArrayList<Node> t) {
        deleteButton.setEnabled(false);
        deleteButton.setText("Deleting…");
        final int gen = generation;
        io.execute(() -> {
            final boolean[] ok = new boolean[t.size()];
            final ArrayList<String> paths = new ArrayList<>();
            for (int i = 0; i < t.size(); i++) {
                File f = new File(t.get(i).path());
                ok[i] = deleteAll(f) || !f.exists();
                if (ok[i] && !t.get(i).isDir() && paths.size() < 500) paths.add(f.getAbsolutePath());
            }
            // tell the gallery and other apps these files are gone
            if (!paths.isEmpty()) MediaScannerConnection.scanFile(this, paths.toArray(new String[0]), null, null);
            ui.post(() -> {
                deleteButton.setEnabled(true);
                if (gen != generation) return;
                long freed = 0;
                int failed = 0;
                boolean folderFailed = false;
                for (int i = 0; i < t.size(); i++) {
                    Node n = t.get(i);
                    if (ok[i]) {
                        freed += n.size;
                        remove(n);
                    } else {
                        failed++;
                        folderFailed |= n.isDir();
                    }
                }
                selected.clear();
                files.removeIf(n -> n.gone);
                for (Node n : files) {
                    if (n.dupOf != null && n.dupOf.gone) { // its original was deleted: this is now the only copy
                        n.dupOf = null;
                        n.flags &= ~F_DUP;
                    }
                }
                computeTotals();
                updateStorage();
                rebuild();
                if (failed == 0) {
                    toast("Freed " + size(freed));
                } else {
                    new AlertDialog.Builder(this)
                            .setTitle(failed + (failed == 1 ? " item" : " items") + " could not be deleted")
                            .setMessage("Freed " + size(freed) + ". Android protects some files, or another app is using them.")
                            .setPositiveButton("OK", null)
                            .show();
                    if (folderFailed) startScan(); // part of a folder may be gone: read the sizes again
                }
            });
        });
    }

    static boolean deleteAll(File f) {
        File[] inside = f.isDirectory() ? f.listFiles() : null;
        if (inside != null) for (File c : inside) deleteAll(c);
        return f.delete();
    }

    /** Take a deleted node out of the tree and off its parents' sizes. */
    private void remove(Node n) {
        markGone(n);
        Node p = n.parent;
        if (p == null) return;
        ArrayList<Node> left = new ArrayList<>(Arrays.asList(p.kids));
        left.remove(n);
        p.kids = left.toArray(new Node[0]);
        for (; p != null; p = p.parent) p.size -= n.size;
    }

    private void markGone(Node n) {
        n.gone = true;
        if (n.kids != null) for (Node k : n.kids) markGone(k);
    }

    // ---- rows --------------------------------------------------------------------------------------------

    static final class Holder {
        CheckBox check;
        ImageView icon;
        TextView title, sub, size, action;
        Object row;
    }

    private final class RowAdapter extends BaseAdapter {
        @Override
        public int getCount() {
            return rows.size();
        }

        @Override
        public Object getItem(int pos) {
            return rows.get(pos);
        }

        @Override
        public long getItemId(int pos) {
            return pos;
        }

        @Override
        public View getView(int pos, View v, ViewGroup parent) {
            final Holder h;
            if (v == null) {
                h = new Holder();
                LinearLayout row = new LinearLayout(MainActivity.this);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setPadding(dp(8), dp(10), dp(14), dp(10));
                row.setMinimumHeight(dp(64));
                h.check = new CheckBox(MainActivity.this);
                h.check.setFocusable(false);
                h.check.setOnClickListener(x -> {
                    if (h.row instanceof Node) toggle((Node) h.row);
                });
                row.addView(h.check, new LinearLayout.LayoutParams(dp(44), dp(44)));
                h.icon = new ImageView(MainActivity.this);
                LinearLayout.LayoutParams il = new LinearLayout.LayoutParams(dp(36), dp(36));
                il.setMargins(dp(6), 0, dp(10), 0);
                row.addView(h.icon, il);
                LinearLayout mid = new LinearLayout(MainActivity.this);
                mid.setOrientation(LinearLayout.VERTICAL);
                h.title = text("", 15, TEXT);
                h.title.setMaxLines(2);
                h.title.setEllipsize(TextUtils.TruncateAt.MIDDLE);
                mid.addView(h.title);
                h.sub = text("", 12, SUB);
                h.sub.setMaxLines(2);
                h.sub.setEllipsize(TextUtils.TruncateAt.START);
                mid.addView(h.sub);
                row.addView(mid, new LinearLayout.LayoutParams(0, -2, 1));
                LinearLayout right = new LinearLayout(MainActivity.this);
                right.setOrientation(LinearLayout.VERTICAL);
                right.setGravity(Gravity.END);
                right.setPadding(dp(10), 0, 0, 0);
                h.size = text("", 15, TEXT);
                h.size.setTypeface(Typeface.DEFAULT_BOLD);
                right.addView(h.size);
                h.action = text("", 13, ACCENT);
                h.action.setPadding(dp(12), dp(6), 0, dp(4));
                h.action.setOnClickListener(x -> {
                    if (!(h.row instanceof Node)) return;
                    Node n = (Node) h.row;
                    if (n.isDir()) onRowClick(n);
                    else openFile(n);
                });
                right.addView(h.action);
                row.addView(right);
                row.setTag(h);
                v = row;
            } else {
                h = (Holder) v.getTag();
            }
            Object o = rows.get(pos);
            h.row = o;
            if (o instanceof AppRow) {
                AppRow a = (AppRow) o;
                h.check.setVisibility(View.GONE);
                h.icon.setVisibility(View.VISIBLE);
                h.icon.setImageDrawable(a.icon);
                h.title.setText(a.label);
                h.sub.setText("App " + size(a.app) + "  ·  Data " + size(a.data) + "  ·  Cache " + size(a.cache));
                h.size.setText(size(a.total()));
                h.action.setVisibility(View.GONE);
            } else {
                Node n = (Node) o;
                h.icon.setVisibility(View.GONE);
                h.check.setVisibility(n.parent == null ? View.INVISIBLE : View.VISIBLE);
                h.check.setChecked(selected.contains(n));
                h.title.setText(n.isDir() ? "📁 " + n.name : n.name);
                String sub;
                if (n.isDir()) {
                    sub = n.kids.length == 0 && n.size == 0 ? "Empty, or locked by Android"
                            : n.kids.length + (n.kids.length == 1 ? " item" : " items");
                } else if (n.dupOf != null && view == V_DUP) {
                    sub = "Copy of " + shortPath(n.dupOf.path()) + "\nin " + shortPath(n.parent.path());
                } else {
                    String date = DateFormat.format("d MMM yyyy", new Date(n.modified)).toString();
                    sub = view == V_FOLDERS ? date : shortPath(n.parent.path()) + "  ·  " + date;
                }
                h.sub.setText(sub);
                h.size.setText(size(n.size));
                h.action.setVisibility(View.VISIBLE);
                h.action.setText(n.isDir() ? "Open ›" : "View");
            }
            return v;
        }
    }

    // ---- helpers -----------------------------------------------------------------------------------------

    private String shortPath(String path) {
        String main = Environment.getExternalStorageDirectory().getAbsolutePath();
        if (path.equals(main)) return "Internal storage";
        return path.startsWith(main + "/") ? path.substring(main.length() + 1) : path;
    }

    private String size(long bytes) {
        return Formatter.formatShortFileSize(this, Math.max(0, bytes));
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private TextView text(String s, int sp, int color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        return t;
    }

    private GradientDrawable round(int color, int radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radiusDp));
        return g;
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }
}
