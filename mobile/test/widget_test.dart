import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:calmi/link_policy.dart';
import 'package:calmi/main.dart';
import 'package:calmi/server_address.dart';
import 'package:calmi/server_screen.dart';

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

  test('local addresses may use http, everything else needs https', () {
    String? read(String text) => parseServerAddress(text)?.toString();
    expect(read('192.168.1.10:13000'), 'http://192.168.1.10:13000/');
    expect(read(' http://10.0.0.5:13000/login?x=1 '), 'http://10.0.0.5:13000/');
    expect(read('172.20.0.2'), 'http://172.20.0.2/');
    expect(read('calmi-may-chu.local:13000'), 'http://calmi-may-chu.local:13000/');
    expect(read('calmi.example'), 'https://calmi.example/');
    expect(read('https://8.8.8.8'), 'https://8.8.8.8/');
    expect(read('https://calmi.example:8443/a'), 'https://calmi.example:8443/');
    for (final bad in [
      '', 'abc', 'hai chữ', 'http://calmi.example', 'http://172.32.0.1', 'http://8.8.8.8', '192.168.1.999',
      'ftp://192.168.1.2', 'javascript:alert(1)', 'https://user:pass@calmi.example', 'file:///sdcard/a.html',
    ]) {
      expect(read(bad), isNull, reason: bad);
    }
  });

  testWidgets('first start asks for the server and keeps 111 within reach', (tester) async {
    await tester.pumpWidget(const MyApp());
    expect(find.text('Kết nối máy chủ Calmi'), findsOneWidget);
    expect(find.textContaining('Gọi 111'), findsOneWidget);
    expect(find.text('Quay lại'), findsNothing);
  });

  testWidgets('only a server that answers is accepted', (tester) async {
    Uri? chosen;
    String? answer = 'Không kết nối được.';
    await tester.pumpWidget(MaterialApp(
      home: ServerScreen(onChosen: (uri) => chosen = uri, check: (_) async => answer),
    ));
    await tester.enterText(find.byType(TextField), 'http://calmi.example');
    await tester.tap(find.text('Kết nối'));
    await tester.pump();
    expect(find.textContaining('Địa chỉ chưa đúng'), findsOneWidget);

    await tester.enterText(find.byType(TextField), '192.168.1.10:13000');
    await tester.tap(find.text('Kết nối'));
    await tester.pumpAndSettle();
    expect(find.text('Không kết nối được.'), findsOneWidget);
    expect(chosen, isNull);

    answer = null;
    await tester.tap(find.text('Kết nối'));
    await tester.pumpAndSettle();
    expect(chosen, Uri.parse('http://192.168.1.10:13000/'));
  });
}
