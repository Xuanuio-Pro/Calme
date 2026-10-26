/// Decides how the WebView handles a main-frame navigation.
enum LinkAction { stayInApp, openExternally, block }

const _externalSchemes = {'tel', 'mailto', 'sms', 'http', 'https'};

LinkAction decideLink(Uri target, Uri home) {
  if (target.scheme == 'about') return LinkAction.stayInApp;
  if (target.scheme == home.scheme &&
      target.host == home.host &&
      target.port == home.port) {
    return LinkAction.stayInApp;
  }
  // Other sites, phone calls and mail go to the system apps, never inside the WebView.
  if (_externalSchemes.contains(target.scheme)) return LinkAction.openExternally;
  return LinkAction.block;
}
