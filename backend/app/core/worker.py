from arq import cron
from arq.connections import RedisSettings

from app.core.config import settings
from app.pet.jobs import run_day_rollover_job
from app.reminders.jobs import dispatch_reminders_job


async def startup(ctx: dict[object, object]) -> None:
    _ = ctx


async def shutdown(ctx: dict[object, object]) -> None:
    _ = ctx


class WorkerSettings:
    functions: list[object] = [run_day_rollover_job, dispatch_reminders_job]
    cron_jobs = [
        cron(run_day_rollover_job, minute={0, 15, 30, 45}),
        cron(dispatch_reminders_job, minute={0, 15, 30, 45}),
    ]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
