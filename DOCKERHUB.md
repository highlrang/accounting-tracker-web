# 입금내역 웹 이미지 배포

## GitHub 설정

[웹 저장소의 Actions Secrets](https://github.com/highlrang/accounting-tracker-web/settings/secrets/actions)에 다음 값을 Repository secrets로 등록한다. API 저장소의 설정은 웹 저장소에 자동으로 공유되지 않는다.

| 이름 | 값 |
|---|---|
| `DOCKERHUB_IMAGE` | 웹 전용 이미지 이름. 예시는 `jhw127/account-web`이다. 태그와 레지스트리 주소는 생략한다. |
| `DOCKERHUB_PASSWORD` | 해당 이미지에 쓰기 가능한 Docker Hub 액세스 토큰 |
| `DOCKERHUB_USERNAME` | 선택 사항. 없으면 `jhw127`을 사용한다. |

| 푸시 브랜치 | GitHub Environment | Watchtower 추적 태그 | 커밋 태그 |
|---|---|---|---|
| develop | develop | `develop-latest` | `develop-<SHA>` |
| product | product | `product-latest` | `product-<SHA>` |

## 서버 설정

웹 컨테이너는 80번 포트에서 정적 파일을 제공하고 `/api/` 요청을 내부 API로 전달한다. 웹과 API는 같은 Docker 네트워크에서 연결할 수 있어야 한다. 기존 Compose 파일의 웹 서비스에 아래 예시와 같이 `API_UPSTREAM`을 지정한다. 실제 서비스 이름과 내부 포트를 사용하고 경로나 끝 슬래시는 붙이지 않는다. 설정이 없거나 형식이 틀리면 컨테이너 시작 단계에서 중단된다.

```yaml
services:
  web:
    image: jhw127/account-web:develop-latest
    environment:
      API_UPSTREAM: http://account-api-dev:8080
    ports:
      - "127.0.0.1:8081:80"
```

운영에서는 `product-latest`와 운영 전용 API 주소를 지정한다. 새 환경변수를 적용할 때는 컨테이너를 다시 생성한다. Watchtower가 해당 태그를 이미 추적하고 있다면 푸시 전에 설정을 준비한다. DB 접속 정보와 Docker Hub 비밀번호는 웹 컨테이너에 전달하지 않는다.

## 빌드와 점검

1. Node.js 20 환경에서 `npm ci`, `npm run typecheck`를 실행한다. 로컬 개발 시 `npm run dev`는 기본적으로 localhost:8080을 사용한다. 개발 주소 변경은 Git에서 제외된 `.env.development.local`의 `VITE_API_BASE_URL`로 지정한다.
2. CI는 `VITE_APP_VERSION`에 커밋 SHA를 지정하고 `npm run build:image`를 한 번 실행한다. API 요청의 `X-App-Version`과 이미지의 revision에 같은 SHA가 들어간다.
3. 같은 빌드에서 분리한 소스맵은 `sourcemaps-<SHA>` 아티팩트로 90일간 보관한다. 공개 저장소의 아티팩트는 읽기 권한이 있는 사용자가 내려받을 수 있다. 소스 원문은 제외하지만 경로와 심볼 정보는 남는다.
4. Dockerfile은 빌드된 dist와 Nginx 설정만 사용한다. 이미지에는 소스맵이 포함되지 않는다. CI는 linux/amd64와 linux/arm64용 이미지를 게시하며 서버에 직접 접속하지 않는다.
