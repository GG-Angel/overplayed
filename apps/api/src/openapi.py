import json

from src.server import build_app


def main() -> None:
    print(json.dumps(build_app().openapi(), indent=2))


if __name__ == "__main__":
    main()
