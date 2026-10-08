/** Window event fired when a push notification arrives while the app is open (Android doesn't show those itself). */
export const PUSH_EVENT = 'rcf:push'

export interface PushDetail {
  title: string
  body: string
}
