declare const __BRIM_WX_BUILD__: boolean;

function isWeChatDevelopment(): boolean {
  try {
    return wx.getAccountInfoSync().miniProgram.envVersion === 'develop';
  } catch {
    return false;
  }
}

// A development build is required on both platforms. On WeChat an uploaded
// development package must also lose GM access as soon as it goes to trial or release.
export const IS_DEV_BUILD = __DEV__ && (!__BRIM_WX_BUILD__ || isWeChatDevelopment());
