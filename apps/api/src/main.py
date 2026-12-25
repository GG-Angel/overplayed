import asyncio
import logging

import uvicorn
from fastapi import FastAPI
from prometheus_fastapi_instrumentator import Instrumentator

from src.core.config import Config
from src.core.log import configure_logging
from src.server import build_app, build_lifespan


async def main():
    config = Config()
    configure_logging(debug=config.app.debug)

    app = build_app(debug=config.app.debug, lifespan=build_lifespan(config))
    metrics_app = FastAPI()

    Instrumentator().instrument(app).expose(metrics_app)

    configs = [
        uvicorn.Config(
            app,
            host="0.0.0.0",
            port=8080,
            proxy_headers=True,
            forwarded_allow_ips="*",
        ),
        uvicorn.Config(
            metrics_app,
            host="0.0.0.0",
            port=9090,
        ),
    ]

    logging.getLogger("uvicorn.access").addFilter(
        lambda record: "/metrics" not in record.getMessage()
    )

    await asyncio.wait(
        [asyncio.create_task(uvicorn.Server(config).serve()) for config in configs],
        return_when=asyncio.FIRST_COMPLETED,
    )


if __name__ == "__main__":
    asyncio.run(main())
