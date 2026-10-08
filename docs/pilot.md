# OC-HUB pilot guide

For Aniekan and the 2–3 organizers trying OC-HUB at a midweek service before everyone gets it.

## 1. Install

**Android**
1. If you had the old test app ("RCF Media Hub"), **uninstall it first**. The real app is signed differently, so Android won't install it over the test one ("App not installed"). You only do this once.
2. Open **https://oc-hub-futa.vercel.app** on the phone and tap **Get the Android app**, or tap the APK link Aniekan sends on WhatsApp.
3. Open the downloaded `oc-hub.apk`. If Android asks, allow **Install unknown apps** for Chrome / WhatsApp, then tap **Install**.
4. Open **OC-HUB** and allow notifications when asked. That's how reminders arrive.

**iPhone**: open **https://oc-hub-futa.vercel.app** in Safari, tap Share, then **Add to Home Screen**. Everything works except the OBS remote and push reminders. Check announcements on Home.

## 2. Sign up

Tap **Create your profile** and enter your name, phone number, level and a password. 400L also pick a unit. Then wait: an admin approves you, and the app opens once you're approved. Your level can't be changed later, so pick carefully.

## 3. What to try during the service (Monday or Wednesday, 6pm)

| Who | Try this | Looking for |
|---|---|---|
| Everyone | **Home**: your next duty (service, time, unit) | Is it right? |
| Everyone | **Roster**: this week's units; "Can't make it" with a reason on a future service | Does the executive see it? |
| Whoever is on Power | **Power**: Start generator when it's switched on, Stop when it's off, Log fuel with a receipt photo | Did it save, even with weak network? |
| Executive | **Roster → Attendance**: mark absent or excused after the service | Does the tally look right? |
| Executive | **Announcements → New**: a short test to everyone | Did everyone get the push? |
| Media / OBS person | **OBS** tab on the church Wi-Fi: connect, switch a scene, mute a mic. Only hold Go live if you mean it | Was it smooth? Any lag? |

## 4. Reporting problems

Take a screenshot and send it to Aniekan on WhatsApp with one line about what you tapped and what you expected. Note the time, which helps find it in the logs.

## 5. Updates

When a new version is out, a yellow bar appears at the top of the app: **New version of OC-HUB · Download**. Tap Download, open the file, then tap **Update** (not uninstall). You stay signed in and nothing is lost. If you tap **Later**, it shows again the next time you open the app.

## 6. OBS laptop checklist (one-time, at church)

1. OBS 28 or newer.
2. **Tools → WebSocket Server Settings**: tick **Enable WebSocket server**, set a password, and click **Apply**. **Show Connect Info** shows the laptop's IP address.
3. Give the laptop a fixed IP so the app doesn't need re-typing. Either:
   - **On the laptop:** Settings → Network & Internet → Wi-Fi → (church network) → IP assignment → Edit → Manual, using the current IP's first three numbers with `.200` at the end; or
   - **In the router:** DHCP → Address reservation.
4. Phone and laptop on the **same Wi-Fi**. In OC-HUB → OBS, enter the IP, port `4455` and the password.
