import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'server_address.dart';

typedef ServerCheck = Future<String?> Function(Uri server);

/// Null when a Calmi server answers at [server], otherwise the reason to show.
Future<String?> checkServer(Uri server) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 6);
  try {
    final request = await client.getUrl(server.resolve('/health')).timeout(const Duration(seconds: 8));
    final response = await request.close().timeout(const Duration(seconds: 8));
    final body = await response.transform(utf8.decoder).join().timeout(const Duration(seconds: 8));
    final reply = response.statusCode == 200 ? jsonDecode(body) : null;
    if (reply is Map && reply['data'] is Map && reply['data']['status'] == 'healthy') return null;
    return 'Địa chỉ này không phải máy chủ Calmi, hoặc máy chủ chưa chạy xong.';
  } on HandshakeException {
    return 'Chứng chỉ HTTPS của máy chủ không hợp lệ.';
  } on FormatException {
    return 'Địa chỉ này không phải máy chủ Calmi.';
  } catch (_) {
    return 'Không kết nối được. Kiểm tra máy chủ đang chạy và điện thoại cùng mạng Wi-Fi với máy chủ.';
  } finally {
    client.close(force: true);
  }
}

/// Asks where the Calmi server is. The answer is kept on this phone.
class ServerScreen extends StatefulWidget {
  const ServerScreen({super.key, required this.onChosen, this.current, this.onCancel, this.check = checkServer});

  final Uri? current;
  final ValueChanged<Uri> onChosen;
  final VoidCallback? onCancel;
  final ServerCheck check;

  @override
  State<ServerScreen> createState() => _ServerScreenState();
}

class _ServerScreenState extends State<ServerScreen> {
  late final _address = TextEditingController(text: widget.current?.origin ?? '');
  String? _error;
  bool _checking = false;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _connect() async {
    if (_checking) return;
    final server = parseServerAddress(_address.text);
    if (server == null) {
      setState(() => _error = 'Địa chỉ chưa đúng. Ngoài mạng nội bộ, địa chỉ phải bắt đầu bằng https://');
      return;
    }
    setState(() {
      _checking = true;
      _error = null;
    });
    final problem = await widget.check(server);
    if (!mounted) return;
    setState(() {
      _checking = false;
      _error = problem;
    });
    if (problem == null) widget.onChosen(server);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF1F0FF),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Kết nối máy chủ Calmi',
                      style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  const Text('Nhập địa chỉ do nhà trường hoặc người cài đặt Calmi cung cấp. Bạn chỉ cần nhập một lần.'),
                  const SizedBox(height: 24),
                  TextField(
                    controller: _address,
                    keyboardType: TextInputType.url,
                    textInputAction: TextInputAction.go,
                    autocorrect: false,
                    enableSuggestions: false,
                    onSubmitted: (_) => _connect(),
                    decoration: InputDecoration(
                      labelText: 'Địa chỉ máy chủ',
                      hintText: '192.168.1.10:13000',
                      errorText: _error,
                      errorMaxLines: 4,
                      filled: true,
                      fillColor: Colors.white,
                      border: const OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: _checking ? null : _connect,
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                    child: Text(_checking ? 'Đang kiểm tra…' : 'Kết nối'),
                  ),
                  if (widget.onCancel != null)
                    TextButton(onPressed: widget.onCancel, child: const Text('Quay lại')),
                  const SizedBox(height: 24),
                  const EmergencyCall(),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Help stays one tap away even when the app cannot reach its server.
class EmergencyCall extends StatelessWidget {
  const EmergencyCall({super.key});

  @override
  Widget build(BuildContext context) => TextButton.icon(
        onPressed: () => launchUrl(Uri.parse('tel:111')),
        icon: const Icon(Icons.phone),
        label: const Text('Cần giúp ngay? Gọi 111 (miễn phí, 24/7)'),
      );
}
