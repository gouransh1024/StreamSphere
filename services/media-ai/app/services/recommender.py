from collections import Counter
from typing import Any, Dict, List
from app.schemas import CatalogItem, WatchHistoryItem


def rank_recommendations(
    user_id: str,
    catalog: List[CatalogItem],
    watch_history: List[WatchHistoryItem],
    limit: int = 8,
) -> Dict[str, Any]:
    if not catalog:
        return {"user_id": user_id, "strategy": "empty_catalog", "items": []}

    watched_ids = {h.content_id for h in watch_history}
    completed_ids = {h.content_id for h in watch_history if h.completed or h.progress_pct >= 90}

    # Cold-start safe fallback for new users with zero watch history
    if not watch_history:
        sorted_cold = sorted(
            catalog,
            key=lambda c: (c.rating_avg * 20) + min(c.views_count / 1000.0, 40) + (c.release_year - 2020) * 2,
            reverse=True,
        )[:limit]
        return {
            "user_id": user_id,
            "strategy": "cold_start_trending_fallback",
            "items": [
                {
                    **item.model_dump(),
                    "score": round(item.rating_avg * 20 + min(item.views_count / 1000.0, 40), 2),
                    "reason": "Trending & top-rated for new viewers",
                }
                for item in sorted_cold
            ],
        }

    # Build genre and category affinity vectors weighted by watch progress
    genre_weights: Counter[str] = Counter()
    category_weights: Counter[str] = Counter()
    catalog_map = {c.id: c for c in catalog}

    for h in watch_history:
        weight = max(h.progress_pct / 100.0, 0.15) * (1.35 if h.completed else 1.0)
        item = catalog_map.get(h.content_id)
        cat = h.category or (item.category if item else "")
        genres = h.genres or (item.genres if item else [])
        if cat:
            category_weights[cat.lower()] += weight * 1.5
        for g in genres:
            genre_weights[g.lower()] += weight

    scored = []
    for item in catalog:
        if item.id in completed_ids:
            continue
        cat_score = category_weights.get(item.category.lower(), 0.0) * 22.0
        genre_score = sum(genre_weights.get(g.lower(), 0.0) for g in item.genres) * 16.0
        popularity_score = min(item.views_count / 1200.0, 20.0)
        rating_score = item.rating_avg * 8.0
        resume_bonus = 18.0 if item.id in watched_ids else 0.0
        total = round(cat_score + genre_score + popularity_score + rating_score + resume_bonus, 2)

        top_genre = item.genres[0] if item.genres else item.category
        reason = (
            "Continue where you left off"
            if item.id in watched_ids
            else f"Matches your taste in {item.category} & {top_genre}"
            if (cat_score + genre_score) > 0
            else "Popular across StreamSphere"
        )
        scored.append({**item.model_dump(), "score": total, "reason": reason})

    scored.sort(key=lambda x: x["score"], reverse=True)
    return {
        "user_id": user_id,
        "strategy": "personalized_content_affinity",
        "items": scored[:limit],
        "profile_signals": {
            "top_categories": [k for k, _ in category_weights.most_common(3)],
            "top_genres": [k for k, _ in genre_weights.most_common(5)],
        },
    }


def compute_viewing_analytics(
    catalog: List[CatalogItem],
    watch_history: List[WatchHistoryItem],
    active_sessions_count: int = 0,
    failed_jobs_count: int = 0,
) -> Dict[str, Any]:
    total_views = sum(c.views_count for c in catalog)
    by_category: Dict[str, int] = {}
    by_plan: Dict[str, int] = {}
    for c in catalog:
        by_category[c.category] = by_category.get(c.category, 0) + 1
        by_plan[c.required_plan_id] = by_plan.get(c.required_plan_id, 0) + 1

    completion_rate = 0.0
    if watch_history:
        completed = sum(1 for h in watch_history if h.completed or h.progress_pct >= 90)
        completion_rate = round((completed / len(watch_history)) * 100.0, 2)

    return {
        "total_titles": len(catalog),
        "total_views": total_views,
        "active_sessions": active_sessions_count,
        "failed_jobs": failed_jobs_count,
        "completion_rate_pct": completion_rate,
        "titles_by_category": by_category,
        "titles_by_plan": by_plan,
    }
