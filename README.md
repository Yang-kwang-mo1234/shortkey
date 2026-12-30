# Shortkey

어느 앱을 쓰고 있든 키 하나로 맥 단축키 118개를 띄워 보고 검색하는 메뉴 막대 앱입니다.

- **⌃⌥K**를 누르면 지금 쓰는 앱 위에 목록이 열립니다. 전체 화면 앱 위에도 열립니다.
- 다시 누르거나, `esc`를 누르거나, 창 밖을 클릭하면 닫힙니다. 쓰던 앱은 그대로 맨 앞에 남습니다.
- 추천 20개와 맥 기본 98개로 나뉘어 있고, 지금 쓰는 앱의 단축키가 먼저 나옵니다.
- `스크린샷`이나 `폴더`처럼 하고 싶은 일로 찾거나, `cmd c`나 `⌘⇧4`처럼 키 조합으로 찾습니다. 키 순서는 상관없습니다.

네트워크를 쓰지 않고, 누른 키를 기록하지 않습니다.

## 필요한 것

- macOS 15 이상
- 빌드할 때: [Node.js](https://nodejs.org), [Rust](https://rustup.rs), Xcode Command Line Tools

## 실행과 빌드

```bash
npm install
npm run tauri dev     # 개발용으로 실행
npm run tauri build   # 앱 만들기
```

만든 앱은 `src-tauri/target/release/bundle/macos/Shortkey.app`에 있습니다. `응용 프로그램` 폴더로 옮겨 쓰세요. 자동 실행은 앱의 위치를 기억하므로, 옮긴 다음에 켜야 합니다.

**서명하지 않은 앱입니다.** 직접 빌드한 맥에서는 바로 열리지만, 다른 맥으로 보내면 macOS가 실행을 막습니다. 그때는 `시스템 설정 > 개인정보 보호 및 보안`에서 `그래도 열기`를 누르세요.

## 여는 키 바꾸기

1. 메뉴 막대의 `K` 아이콘에서 `설정…`을 고르거나, 목록 창의 톱니 버튼을 누릅니다.
2. `변경`을 누르고 새 키를 누릅니다. `esc`를 누르면 취소합니다.
3. 새 키를 한 번 더 눌러 `잘 동작해요`가 나오는지 봅니다.

`⌘Q`처럼 맥이 이미 쓰는 키는 고를 수 없습니다. 다른 앱이 같은 키를 쓰면 Shortkey가 열리지 않을 수 있으니, 3번에서 확인하세요.

설정은 `~/Library/Application Support/dev.shortkey.desktop/settings.json`에 저장됩니다. 이 파일이 망가지면 기본값으로 시작합니다.

## 단축키 고치기

| 파일 | 내용 |
|---|---|
| `src/data/macos-recommended.json` | 추천 20개 |
| `src/data/macos-basic.json` | 맥 기본 98개 |

고친 다음 `npm test`를 실행하면 빠진 항목이나 잘못된 키를 찾아 줍니다.

## 테스트

```bash
npm test
cargo test --manifest-path src-tauri/Cargo.toml
```
