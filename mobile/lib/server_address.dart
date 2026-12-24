/// Reads the server address a person types, and decides which ones are acceptable.
///
/// Returns only the origin (scheme, host, port). Plain HTTP is accepted for this phone and
/// private networks only: anywhere else passwords and messages would travel unprotected.
Uri? parseServerAddress(String input) {
  final text = input.trim();
  if (text.isEmpty || text.contains(RegExp(r'\s'))) return null;
  final hasScheme = text.contains('://');
  var uri = Uri.tryParse(hasScheme ? text : 'https://$text');
  if (uri == null || uri.host.isEmpty || uri.userInfo.isNotEmpty) return null;
  final private = isPrivateHost(uri.host);
  if (!hasScheme && private) uri = Uri.tryParse('http://$text');
  if (uri == null || (uri.scheme != 'https' && uri.scheme != 'http')) return null;
  if (uri.scheme == 'http' && !private) return null;
  // A public name ends in letters or is a valid IPv4 address ("192.168.1.999" is neither).
  if (!private && !_publicHost.hasMatch(uri.host)) return null;
  return Uri(
    scheme: uri.scheme,
    host: uri.host,
    port: uri.hasPort ? uri.port : null,
    path: '/',
  );
}

const _byte = r'(25[0-5]|2[0-4]\d|1?\d?\d)';
final _publicHost = RegExp('^(($_byte\\.){3}$_byte|.+\\.[a-zA-Z][a-zA-Z0-9-]*)\$');

bool isPrivateHost(String host) {
  final name = host.toLowerCase();
  if (name == 'localhost' || name.endsWith('.local')) return true;
  final match = RegExp(r'^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$').firstMatch(name);
  if (match == null) return false;
  final parts = [for (var i = 1; i <= 4; i++) int.parse(match.group(i)!)];
  if (parts.any((part) => part > 255)) return false;
  final [a, b, _, _] = parts;
  return a == 10 ||
      a == 127 ||
      (a == 172 && b >= 16 && b <= 31) ||
      (a == 192 && b == 168) ||
      (a == 169 && b == 254) ||
      (a == 100 && b >= 64 && b <= 127); // private VPNs such as Tailscale
}
