.PHONY: setup check py-check js-check backend mobile eval stats

setup:
	uv sync
	npm install

check: py-check js-check

py-check:
	uv run ruff check .
	uv run ruff format --check .
	uv run mypy
	uv run pytest -q

js-check:
	npm run check

backend:
	uv run --extra doctr uvicorn fairsplit.app:app --host 0.0.0.0 --port 8000

mobile:
	cd mobile && npx expo start

eval:
	uv run --extra eval python -m eval.run $(ARGS)

stats:
	uv run python -m fairsplit.events
