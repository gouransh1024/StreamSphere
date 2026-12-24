from fastapi import APIRouter
from app.schemas import AnalyticsRequest, ApiResponse, RecommendationRequest
from app.services.recommender import compute_viewing_analytics, rank_recommendations

router = APIRouter(prefix="/v1", tags=["Recommendations & Analytics"])


@router.post("/recommendations", response_model=ApiResponse)
def get_recommendations(req: RecommendationRequest):
    result = rank_recommendations(
        user_id=req.user_id,
        catalog=req.catalog,
        watch_history=req.watch_history,
        limit=req.limit,
    )
    return ApiResponse(success=True, data=result)


@router.post("/analytics/summary", response_model=ApiResponse)
def get_analytics_summary(req: AnalyticsRequest):
    result = compute_viewing_analytics(
        catalog=req.catalog,
        watch_history=req.watch_history,
        active_sessions_count=req.active_sessions_count,
        failed_jobs_count=req.failed_jobs_count,
    )
    return ApiResponse(success=True, data=result)
