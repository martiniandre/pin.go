from arq.connections import RedisSettings

from app.core.config import settings


async def startup(ctx: dict[str, object]) -> None:
    _ = ctx


async def shutdown(ctx: dict[str, object]) -> None:
    _ = ctx


class WorkerSettings:
    functions: list[object] = []
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
