import uvicorn
from prometheus_client import start_http_server
from prometheus_fastapi_instrumentator import Instrumentator

from src.core.config import Config
from src.core.log import configure_logging
from src.server import build_app, build_lifespan


def main() -> None:
    config = Config()
    configure_logging(debug=config.app.debug)

    app = build_app(debug=config.app.debug, lifespan=build_lifespan(config))
    Instrumentator().instrument(app)

    start_http_server(9090)
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8080,
        proxy_headers=True,
        forwarded_allow_ips="*",
        log_config=None,
    )


if __name__ == "__main__":
    main()
