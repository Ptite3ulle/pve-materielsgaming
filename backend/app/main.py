from fastapi import FastAPI

app = FastAPI(
    title="Materielsgaming Cloud API",
    version="0.1.0",
    description="API de départ pour le laboratoire cloud Materielsgaming.",
)


@app.get("/api/health", tags=["santé"])
def health_check() -> dict[str, str]:
    """Indique que le processus API répond, sans prétendre valider ses dépendances."""
    return {"status": "ok", "service": "api"}
