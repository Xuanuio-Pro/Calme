import 'package:flutter_test/flutter_test.dart';

import 'package:calmi/link_policy.dart';
import 'package:calmi/main.dart';

void main() {
  final home = Uri.parse('https://app.calmi.vn/');

  test('same origin stays inside the app', () {
    expect(decideLink(Uri.parse('https://app.calmi.vn/#auth=reset&token=x'), home), LinkAction.stayInApp);
    expect(decideLink(Uri.parse('about:blank'), home), LinkAction.stayInApp);
  });

  test('phone, mail and other sites open in system apps', () {
    expect(decideLink(Uri.parse('tel:111'), home), LinkAction.openExternally);
    expect(decideLink(Uri.parse('mailto:hotro@calmi.vn'), home), LinkAction.openExternally);
    expect(decideLink(Uri.parse('https://evil.example/login'), home), LinkAction.openExternally);
    // Same host on another port or scheme is a different origin.
    expect(decideLink(Uri.parse('http://app.calmi.vn/'), home), LinkAction.openExternally);
    expect(decideLink(Uri.parse('https://app.calmi.vn:8443/'), home), LinkAction.openExternally);
  });

  test('unknown schemes are blocked', () {
    expect(decideLink(Uri.parse('intent://scan/#Intent;scheme=zxing;end'), home), LinkAction.block);
    expect(decideLink(Uri.parse('javascript:alert(1)'), home), LinkAction.block);
    expect(decideLink(Uri.parse('file:///sdcard/a.html'), home), LinkAction.block);
  });

  testWidgets('build without APP_WEB_URL shows a configuration error', (tester) async {
    await tester.pumpWidget(const MyApp(webUrl: ''));
    expect(find.text('Thiếu cấu hình'), findsOneWidget);
  });
}
