import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import 'link_policy.dart';
import 'server_address.dart';
import 'server_screen.dart';

/// Optional default server, set at build time: --dart-define=APP_WEB_URL=https://...
/// Without it the app asks for the address on first start.
const String appWebUrl = String.fromEnvironment('APP_WEB_URL');

const _serverKey = 'server_address';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final store = await SharedPreferences.getInstance();
  final saved = parseServerAddress(store.getString(_serverKey) ?? '');
  runApp(MyApp(
    server: saved ?? parseServerAddress(appWebUrl),
    onServerChosen: (server) => store.setString(_serverKey, server.origin),
  ));
}

class MyApp extends StatefulWidget {
  const MyApp({super.key, this.server, this.onServerChosen});

  final Uri? server;
  final ValueChanged<Uri>? onServerChosen;

  @override
  State<MyApp> createState() => _MyAppState();
}

class _MyAppState extends State<MyApp> {
  late Uri? _server = widget.server;
  bool _changing = false;

  @override
  Widget build(BuildContext context) {
    final server = _server;
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Calmi',
      theme: ThemeData(colorSchemeSeed: const Color(0xFF6C7AC9)),
      home: server == null || _changing
          ? ServerScreen(
              current: server,
              onCancel: server == null ? null : () => setState(() => _changing = false),
              onChosen: (chosen) {
                widget.onServerChosen?.call(chosen);
                setState(() {
                  _server = chosen;
                  _changing = false;
                });
              },
            )
          : WebViewPage(
              key: ValueKey(server.origin),
              home: server,
              onChangeServer: () => setState(() => _changing = true),
            ),
    );
  }
}

class WebViewPage extends StatefulWidget {
  const WebViewPage({super.key, required this.home, required this.onChangeServer});

  final Uri home;
  final VoidCallback onChangeServer;

  @override
  State<WebViewPage> createState() => _WebViewPageState();
}

class _WebViewPageState extends State<WebViewPage> {
  late final WebViewController _controller;
  bool _isLoading = true;
  bool _loadFailed = false;

  @override
  void initState() {
    super.initState();

    late final PlatformWebViewControllerCreationParams params;
    if (WebViewPlatform.instance is WebKitWebViewPlatform) {
      params = WebKitWebViewControllerCreationParams(
        allowsInlineMediaPlayback: true,
        mediaTypesRequiringUserAction: const <PlaybackMediaTypes>{},
      );
    } else {
      params = const PlatformWebViewControllerCreationParams();
    }

    _controller = WebViewController.fromPlatformCreationParams(
      params,
      onPermissionRequest: _onPermissionRequest,
    )
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setOverScrollMode(WebViewOverScrollMode.never)
      ..setVerticalScrollBarEnabled(false)
      ..enableZoom(false)
      // The login page shows "Đổi máy chủ" when this channel exists.
      ..addJavaScriptChannel('CalmiApp', onMessageReceived: (message) {
        if (message.message == 'change-server') widget.onChangeServer();
      })
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: _onNavigationRequest,
          onPageStarted: (String url) {
            if (mounted) {
              setState(() => _isLoading = true);
            }
          },
          onPageFinished: (String url) async {
            await _controller.runJavaScript(
              "window.scrollTo(0, 0);",
            );

            await _controller.runJavaScript('''
              (function() {
                const style = document.createElement('style');
                style.innerHTML = `
                  html, body {
                    margin: 0 !important;
                    padding: 0 !important;
                    overscroll-behavior: none !important;
                    background: #ffffff !important;
                  }
                  * {
                    -webkit-tap-highlight-color: transparent;
                  }
                `;
                document.head.appendChild(style);
              })();
            ''');

            if (mounted) {
              setState(() => _isLoading = false);
            }
          },
          onWebResourceError: (WebResourceError error) {
            debugPrint('WebView error: ${error.errorCode} ${error.description}');
            // Sub-resource failures (an image, a font) must not hide a working page.
            if (error.isForMainFrame ?? true) {
              if (mounted) {
                setState(() {
                  _loadFailed = true;
                  _isLoading = false;
                });
              }
            }
          },
        ),
      )
      ..loadRequest(widget.home);

    if (_controller.platform is AndroidWebViewController) {
      AndroidWebViewController.enableDebugging(kDebugMode);
      (_controller.platform as AndroidWebViewController)
        ..setMediaPlaybackRequiresUserGesture(false)
        ..setOnShowFileSelector(_pickImages);
    }
  }

  Future<NavigationDecision> _onNavigationRequest(NavigationRequest request) async {
    final target = Uri.tryParse(request.url);
    if (target == null) return NavigationDecision.prevent;
    switch (decideLink(target, widget.home)) {
      case LinkAction.stayInApp:
        return NavigationDecision.navigate;
      case LinkAction.openExternally:
        final opened = await launchUrl(target, mode: LaunchMode.externalApplication);
        if (!opened && mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Không mở được ${target.scheme == 'tel' ? 'cuộc gọi' : 'liên kết'}: ${target.path}')),
          );
        }
        return NavigationDecision.prevent;
      case LinkAction.block:
        return NavigationDecision.prevent;
    }
  }

  /// Photos for a letter. The system photo picker needs no storage permission, and resizing
  /// turns large or HEIC camera photos into JPEG files the server accepts.
  Future<List<String>> _pickImages(FileSelectorParams params) async {
    final picker = ImagePicker();
    const side = 2000.0;
    try {
      if (params.mode != FileSelectorMode.openMultiple) {
        final image = await picker.pickImage(
            source: ImageSource.gallery, maxWidth: side, maxHeight: side, imageQuality: 85);
        return [if (image != null) Uri.file(image.path).toString()];
      }
      final images = await picker.pickMultiImage(maxWidth: side, maxHeight: side, imageQuality: 85, limit: 5);
      return [for (final image in images) Uri.file(image.path).toString()];
    } on PlatformException catch (error) {
      debugPrint('Image picker failed: ${error.code}');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Không mở được thư viện ảnh.')));
      }
      return [];
    }
  }

  /// The page only gets the microphone after the OS grants it; nothing else is granted.
  Future<void> _onPermissionRequest(WebViewPermissionRequest request) async {
    final onlyMicrophone = request.types.isNotEmpty &&
        request.types.every((t) => t == WebViewPermissionResourceType.microphone);
    if (!onlyMicrophone) {
      await request.deny();
      return;
    }
    final status = await Permission.microphone.request();
    if (status.isGranted) {
      await request.grant();
      return;
    }
    await request.deny();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: const Text('Calmi cần quyền micro để trò chuyện bằng giọng nói.'),
        action: status.isPermanentlyDenied
            ? SnackBarAction(label: 'Mở cài đặt', onPressed: openAppSettings)
            : null,
      ),
    );
  }

  Future<void> _handleBack() async {
    if (_loadFailed) {
      await SystemNavigator.pop();
      return;
    }
    Object? handled;
    try {
      handled = await _controller.runJavaScriptReturningResult(
        'typeof window.calmiGoBack === "function" ? window.calmiGoBack() : false',
      );
    } catch (e) {
      debugPrint('Back bridge failed: $e');
    }
    // Android returns the JS value as bool, iOS may return 1/0.
    if (handled == true || handled == 1 || handled == 'true') return;
    await SystemNavigator.pop();
  }

  void _retry() {
    setState(() {
      _loadFailed = false;
      _isLoading = true;
    });
    _controller.loadRequest(widget.home);
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _handleBack();
      },
      child: Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          child: _loadFailed
              ? MessageScreen(
                  title: 'Không kết nối được',
                  message: 'Kiểm tra kết nối mạng rồi thử lại.',
                  onRetry: _retry,
                  onChangeServer: widget.onChangeServer,
                )
              : Stack(
                  children: [
                    Positioned.fill(
                      child: WebViewWidget(controller: _controller),
                    ),
                    if (_isLoading)
                      const Center(
                        child: CircularProgressIndicator(),
                      ),
                  ],
                ),
        ),
      ),
    );
  }
}

class MessageScreen extends StatelessWidget {
  const MessageScreen({super.key, required this.title, required this.message, this.onRetry, this.onChangeServer});

  final String title;
  final String message;
  final VoidCallback? onRetry;
  final VoidCallback? onChangeServer;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(title, style: Theme.of(context).textTheme.titleLarge, textAlign: TextAlign.center),
                const SizedBox(height: 12),
                Text(message, textAlign: TextAlign.center),
                if (onRetry != null) ...[
                  const SizedBox(height: 24),
                  FilledButton(onPressed: onRetry, child: const Text('Thử lại')),
                ],
                if (onChangeServer != null)
                  TextButton(onPressed: onChangeServer, child: const Text('Đổi máy chủ')),
                const SizedBox(height: 16),
                const EmergencyCall(),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
