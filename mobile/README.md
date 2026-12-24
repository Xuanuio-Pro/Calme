# Calmi Android

WebView bọc web Calmi. Cách cài và nối máy chủ: xem [README gốc](../README.md#cài-app-android-apk).

```bash
flutter pub get
flutter analyze && flutter test
flutter build apk --release
```

## Ký bản release

Gradle đọc `key.properties` tại đường dẫn trong biến môi trường `CALMI_KEY_PROPERTIES`, hoặc tại `android/key.properties`. Không có file này thì bản release được ký bằng khóa debug của máy build.

```properties
storeFile=calmi-release.jks
storePassword=...
keyAlias=calmi
keyPassword=...
```

`storeFile` tính từ thư mục chứa `key.properties`. **Sao lưu cả hai file ở nơi an toàn, không commit.** Mất khóa thì không phát hành được bản cập nhật cài đè lên bản cũ; người dùng phải gỡ app rồi cài lại.

Mỗi bản mới tăng số sau dấu `+` ở `version` trong `pubspec.yaml`.
