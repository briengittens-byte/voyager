from fastapi import FastAPI, APIRouter, HTTPException, Query
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import httpx
import math


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Waze-like Navigation API")
api_router = APIRouter(prefix="/api")

# ---------------- MODELS ----------------

class UserInit(BaseModel):
    device_id: str
    nickname: Optional[str] = None


class User(BaseModel):
    device_id: str
    nickname: str
    points: int = 0
    km_driven: float = 0.0
    reports_count: int = 0
    level: str = "Rookie Rider"
    created_at: str


class SavedPlaceCreate(BaseModel):
    device_id: str
    label: str  # "home", "work", or custom
    name: str
    address: str
    lat: float
    lng: float
    icon: str = "star"  # icon key
    color: str = "#FF6B6B"


class SavedPlace(SavedPlaceCreate):
    id: str
    created_at: str


class IncidentCreate(BaseModel):
    device_id: str
    type: str  # traffic, police, crash, hazard, closure, map_issue
    lat: float
    lng: float
    note: Optional[str] = ""


class Incident(BaseModel):
    id: str
    device_id: str
    type: str
    lat: float
    lng: float
    note: str
    verifications: int = 0
    created_at: str


# ---------------- HELPERS ----------------

def _level_for_points(points: int) -> str:
    if points >= 1000:
        return "Road Legend"
    if points >= 500:
        return "Highway Hero"
    if points >= 200:
        return "Road Explorer"
    if points >= 50:
        return "Daily Driver"
    return "Rookie Rider"


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clean(doc: dict) -> dict:
    doc.pop("_id", None)
    return doc


# ---------------- USER ENDPOINTS ----------------

@api_router.get("/")
async def root():
    return {"service": "waze-like-navigation", "status": "ok"}


@api_router.post("/users/init", response_model=User)
async def init_user(payload: UserInit):
    existing = await db.users.find_one({"device_id": payload.device_id})
    if existing:
        existing = _clean(existing)
        existing["level"] = _level_for_points(existing.get("points", 0))
        return User(**existing)

    nickname = payload.nickname or f"Driver-{payload.device_id[:6]}"
    user = {
        "device_id": payload.device_id,
        "nickname": nickname,
        "points": 0,
        "km_driven": 0.0,
        "reports_count": 0,
        "level": "Rookie Rider",
        "created_at": _now(),
    }
    await db.users.insert_one(user.copy())
    return User(**user)


@api_router.get("/users/{device_id}", response_model=User)
async def get_user(device_id: str):
    doc = await db.users.find_one({"device_id": device_id})
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    doc = _clean(doc)
    doc["level"] = _level_for_points(doc.get("points", 0))
    return User(**doc)


class TripLog(BaseModel):
    device_id: str
    km: float


@api_router.post("/users/trip", response_model=User)
async def log_trip(payload: TripLog):
    doc = await db.users.find_one({"device_id": payload.device_id})
    if not doc:
        raise HTTPException(status_code=404, detail="User not found")
    new_km = round(doc.get("km_driven", 0.0) + max(0.0, payload.km), 2)
    new_points = doc.get("points", 0) + int(max(0.0, payload.km) * 2)  # 2 pts per km
    await db.users.update_one(
        {"device_id": payload.device_id},
        {"$set": {"km_driven": new_km, "points": new_points}},
    )
    doc["km_driven"] = new_km
    doc["points"] = new_points
    doc = _clean(doc)
    doc["level"] = _level_for_points(new_points)
    return User(**doc)


# ---------------- SAVED PLACES ----------------

@api_router.post("/places", response_model=SavedPlace)
async def create_place(payload: SavedPlaceCreate):
    place = {
        "id": str(uuid.uuid4()),
        "created_at": _now(),
        **payload.dict(),
    }
    await db.places.insert_one(place.copy())
    return SavedPlace(**place)


@api_router.get("/places/{device_id}", response_model=List[SavedPlace])
async def list_places(device_id: str):
    cursor = db.places.find({"device_id": device_id}, {"_id": 0})
    places = await cursor.to_list(500)
    return [SavedPlace(**p) for p in places]


@api_router.delete("/places/{place_id}")
async def delete_place(place_id: str):
    res = await db.places.delete_one({"id": place_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Place not found")
    return {"success": True}


# ---------------- INCIDENTS ----------------

@api_router.post("/incidents", response_model=Incident)
async def create_incident(payload: IncidentCreate):
    inc = {
        "id": str(uuid.uuid4()),
        "created_at": _now(),
        "verifications": 0,
        "note": payload.note or "",
        "device_id": payload.device_id,
        "type": payload.type,
        "lat": payload.lat,
        "lng": payload.lng,
    }
    await db.incidents.insert_one(inc.copy())
    # reward reporter +10 pts & increment reports count
    await db.users.update_one(
        {"device_id": payload.device_id},
        {"$inc": {"points": 10, "reports_count": 1}},
    )
    return Incident(**inc)


@api_router.get("/incidents", response_model=List[Incident])
async def list_incidents(
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    radius_km: float = 25.0,
):
    cursor = db.incidents.find({}, {"_id": 0}).sort("created_at", -1)
    incidents = await cursor.to_list(500)
    if lat is not None and lng is not None:
        incidents = [
            i for i in incidents
            if _haversine_km(lat, lng, i["lat"], i["lng"]) <= radius_km
        ]
    return [Incident(**i) for i in incidents]


@api_router.post("/incidents/{incident_id}/verify")
async def verify_incident(incident_id: str, device_id: str = Query(...)):
    res = await db.incidents.update_one(
        {"id": incident_id},
        {"$inc": {"verifications": 1}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Incident not found")
    await db.users.update_one(
        {"device_id": device_id},
        {"$inc": {"points": 2}},
    )
    return {"success": True}


@api_router.delete("/incidents/{incident_id}")
async def delete_incident(incident_id: str, device_id: str = Query(...)):
    res = await db.incidents.delete_one({"id": incident_id, "device_id": device_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Incident not found or not owned by user")
    return {"success": True}


# ---------------- MAP PROXIES ----------------

NOMINATIM_URL = "https://nominatim.openstreetmap.org"
OSRM_URL = "https://router.project-osrm.org"
USER_AGENT = "RouteCompass/1.0 (https://routecompass.app; contact@routecompass.app)"


@api_router.get("/search")
async def search_place(q: str = Query(..., min_length=1), limit: int = 8):
    try:
        async with httpx.AsyncClient(timeout=15) as hc:
            r = await hc.get(
                f"{NOMINATIM_URL}/search",
                params={"q": q, "format": "json", "limit": limit, "addressdetails": 1},
                headers={"User-Agent": USER_AGENT, "Accept-Language": "en"},
            )
            r.raise_for_status()
            data = r.json()
        results = [
            {
                "name": d.get("display_name", "").split(",")[0],
                "address": d.get("display_name", ""),
                "lat": float(d["lat"]),
                "lng": float(d["lon"]),
                "type": d.get("type", ""),
            }
            for d in data
        ]
        return {"results": results}
    except Exception as e:
        logger.error(f"Search error: {e}")
        raise HTTPException(status_code=502, detail="Search service unavailable")


@api_router.get("/route")
async def get_route(
    from_lat: float = Query(...),
    from_lng: float = Query(...),
    to_lat: float = Query(...),
    to_lng: float = Query(...),
    alternatives: bool = True,
):
    coords = f"{from_lng},{from_lat};{to_lng},{to_lat}"
    params = {
        "overview": "full",
        "geometries": "geojson",
        "steps": "true",
        "alternatives": "true" if alternatives else "false",
        "annotations": "false",
    }
    data = None
    last_err = None
    for attempt in range(4):
        try:
            async with httpx.AsyncClient(timeout=45) as hc:
                r = await hc.get(
                    f"{OSRM_URL}/route/v1/driving/{coords}",
                    params=params,
                    headers={"User-Agent": USER_AGENT},
                )
                r.raise_for_status()
                data = r.json()
                if data.get("code") == "Ok":
                    break
        except Exception as e:
            last_err = e
            logger.warning(f"OSRM attempt {attempt + 1} failed: {e}")
            continue

    if not data or data.get("code") != "Ok":
        logger.error(f"Route error after retries: {last_err}")
        raise HTTPException(status_code=502, detail="Routing service unavailable, please retry")

    routes_out = []
    for route in data.get("routes", []):
        steps_list = []
        for leg in route.get("legs", []):
            for step in leg.get("steps", []):
                maneuver = step.get("maneuver", {})
                steps_list.append({
                    "instruction": _maneuver_to_text(maneuver, step.get("name", "")),
                    "distance_m": step.get("distance", 0),
                    "duration_s": step.get("duration", 0),
                    "type": maneuver.get("type", ""),
                    "modifier": maneuver.get("modifier", ""),
                    "name": step.get("name", ""),
                    "location": maneuver.get("location", [0, 0]),
                })
        routes_out.append({
            "distance_m": route.get("distance", 0),
            "duration_s": route.get("duration", 0),
            "geometry": route.get("geometry", {}).get("coordinates", []),
            "steps": steps_list,
        })
    return {"routes": routes_out}


def _maneuver_to_text(maneuver: dict, road: str) -> str:
    t = maneuver.get("type", "")
    mod = maneuver.get("modifier", "")
    road_txt = f" onto {road}" if road else ""
    if t == "depart":
        return f"Head out{road_txt}"
    if t == "arrive":
        return "You have arrived at your destination"
    if t == "turn":
        return f"Turn {mod}{road_txt}"
    if t == "new name":
        return f"Continue{road_txt}"
    if t == "merge":
        return f"Merge {mod}{road_txt}"
    if t == "on ramp":
        return f"Take the ramp {mod}{road_txt}"
    if t == "off ramp":
        return f"Take the exit {mod}{road_txt}"
    if t == "fork":
        return f"Keep {mod}{road_txt}"
    if t == "roundabout" or t == "rotary":
        return f"Enter the roundabout{road_txt}"
    if t == "exit roundabout" or t == "exit rotary":
        return f"Exit the roundabout{road_txt}"
    if t == "end of road":
        return f"Turn {mod} at end of road{road_txt}"
    if t == "continue":
        return f"Continue {mod}{road_txt}".strip()
    return f"{t} {mod}{road_txt}".strip()


# ---------------- APP SETUP ----------------

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
