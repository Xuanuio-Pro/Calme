import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import 'link_policy.dart';

/// Web app URL, set at build time: --dart-define=APP_WEB_URL=https://...
const String appWebUrl = String.fromEnvironment('APP_WEB_URL');

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({super.key, this.webUrl = appWebUrl});

  final String webUrl;

  @override
  Widget build(BuildContext context) {
    final home = Uri.tryParse(webUrl);
    final valid = home != null && home.hasScheme && home.host.isNotEmpty;
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Calmi',
      home: valid
          ? WebViewPage(home: home)
          : const MessageScreen(
              title: 'Thiếu cấu hình',
              message:
                  'Bản build này chưa có địa chỉ web. Build lại với --dart-define=APP_WEB_URL=https://...',
            ),
    );
  }
}

class WebViewPage extends StatefulWidget {
  const WebViewPage({super.key, required this.home});

  final Uri home;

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
          .setMediaPlaybackRequiresUserGesture(false);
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
                  message: 'Kiểm tra kết nối mạng rồi thử lại. Nếu bạn cần giúp ngay, hãy gọi 111.',
                  onRetry: _retry,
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
  const MessageScreen({super.key, required this.title, required this.message, this.onRetry});

  final String title;
  final String message;
  final VoidCallback? onRetry;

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
              ],
            ),
          ),
        ),
      ),
    );
  }
}
