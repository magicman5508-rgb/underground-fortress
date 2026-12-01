# 지하 요새 작업 지침

- [전체 명세](docs/GAME_SPEC.md), [개발 결정](docs/DECISIONS.md), [미정 항목](docs/OPEN_QUESTIONS.md), [로드맵](ROADMAP.md)을 확인한다.
- 게임 규칙은 `src/world.ts`와 `src/recruit.ts`에서 관리하고 Phaser 렌더링 및 DOM 화면과 분리한다.
- 가로 터치와 한국어 UI를 유지한다. 저장 형식을 바꿀 때 기존 저장 데이터와의 호환성을 검토한다.
- 저장소 경로 아래에 배포할 수 있도록 Vite 상대 경로 설정을 유지한다.
- 작업 후 `npm test`와 `npm run build`를 실행한다.
