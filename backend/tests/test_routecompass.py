"""Backend tests for RouteCompass API"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://route-compass-16.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def device_id():
    return f"TEST_{uuid.uuid4().hex[:12]}"


@pytest.fixture(scope="session")
def verifier_device_id():
    return f"TEST_{uuid.uuid4().hex[:12]}"


@pytest.fixture
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---------------- Health ----------------
class TestHealth:
    def test_root(self, client):
        r = client.get(f"{API}/")
        assert r.status_code == 200
        data = r.json()
        assert data.get("status") == "ok"
        assert "service" in data


# ---------------- Users ----------------
class TestUsers:
    def test_init_user_creates(self, client, device_id):
        r = client.post(f"{API}/users/init", json={"device_id": device_id})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["device_id"] == device_id
        assert data["points"] == 0
        assert data["km_driven"] == 0.0
        assert data["level"] == "Rookie Rider"
        assert data["nickname"].startswith("Driver-")

    def test_init_user_idempotent(self, client, device_id):
        # Second call returns existing user, not a new one
        r = client.post(f"{API}/users/init", json={"device_id": device_id, "nickname": "NEWNAME"})
        assert r.status_code == 200
        data = r.json()
        assert data["device_id"] == device_id

    def test_get_user(self, client, device_id):
        r = client.get(f"{API}/users/{device_id}")
        assert r.status_code == 200
        data = r.json()
        assert data["device_id"] == device_id

    def test_get_user_not_found(self, client):
        r = client.get(f"{API}/users/nonexistent_{uuid.uuid4().hex}")
        assert r.status_code == 404

    def test_log_trip(self, client, device_id):
        r = client.post(f"{API}/users/trip", json={"device_id": device_id, "km": 5.5})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["km_driven"] == 5.5
        # 5.5 km * 2 pts/km = int(11.0) = 11
        assert data["points"] == 11

    def test_log_trip_verify_persisted(self, client, device_id):
        r = client.get(f"{API}/users/{device_id}")
        assert r.status_code == 200
        assert r.json()["km_driven"] == 5.5
        assert r.json()["points"] == 11


# ---------------- Places ----------------
class TestPlaces:
    created_id = None

    def test_create_place(self, client, device_id):
        payload = {
            "device_id": device_id,
            "label": "home",
            "name": "TEST_Home",
            "address": "123 Test St",
            "lat": 40.7128,
            "lng": -74.006,
            "icon": "house",
            "color": "#06D6A0",
        }
        r = client.post(f"{API}/places", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["name"] == "TEST_Home"
        assert "id" in data
        TestPlaces.created_id = data["id"]

    def test_list_places(self, client, device_id):
        r = client.get(f"{API}/places/{device_id}")
        assert r.status_code == 200
        places = r.json()
        assert isinstance(places, list)
        assert any(p["id"] == TestPlaces.created_id for p in places)

    def test_delete_place(self, client, device_id):
        assert TestPlaces.created_id
        r = client.delete(f"{API}/places/{TestPlaces.created_id}")
        assert r.status_code == 200
        # Verify deletion
        r2 = client.get(f"{API}/places/{device_id}")
        assert r2.status_code == 200
        assert not any(p["id"] == TestPlaces.created_id for p in r2.json())

    def test_delete_place_not_found(self, client):
        r = client.delete(f"{API}/places/nonexistent-{uuid.uuid4().hex}")
        assert r.status_code == 404


# ---------------- Incidents ----------------
class TestIncidents:
    created_id = None

    def test_create_incident_rewards_points(self, client, device_id):
        # points before
        before = client.get(f"{API}/users/{device_id}").json()["points"]
        reports_before = client.get(f"{API}/users/{device_id}").json()["reports_count"]
        payload = {
            "device_id": device_id,
            "type": "traffic",
            "lat": 40.7128,
            "lng": -74.006,
            "note": "TEST jam",
        }
        r = client.post(f"{API}/incidents", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["type"] == "traffic"
        assert data["verifications"] == 0
        TestIncidents.created_id = data["id"]

        after = client.get(f"{API}/users/{device_id}").json()
        assert after["points"] == before + 10
        assert after["reports_count"] == reports_before + 1

    def test_list_incidents_no_filter(self, client):
        r = client.get(f"{API}/incidents")
        assert r.status_code == 200
        assert any(i["id"] == TestIncidents.created_id for i in r.json())

    def test_list_incidents_radius_filter_includes(self, client):
        # Nearby (same location)
        r = client.get(f"{API}/incidents", params={"lat": 40.7128, "lng": -74.006, "radius_km": 5})
        assert r.status_code == 200
        assert any(i["id"] == TestIncidents.created_id for i in r.json())

    def test_list_incidents_radius_filter_excludes(self, client):
        # Far away (London) with small radius
        r = client.get(f"{API}/incidents", params={"lat": 51.5074, "lng": -0.1278, "radius_km": 5})
        assert r.status_code == 200
        assert not any(i["id"] == TestIncidents.created_id for i in r.json())

    def test_verify_incident(self, client, verifier_device_id):
        # init verifier user
        client.post(f"{API}/users/init", json={"device_id": verifier_device_id})
        before = client.get(f"{API}/users/{verifier_device_id}").json()["points"]
        r = client.post(
            f"{API}/incidents/{TestIncidents.created_id}/verify",
            params={"device_id": verifier_device_id},
        )
        assert r.status_code == 200, r.text
        # verifications increased
        r2 = client.get(f"{API}/incidents")
        match = [i for i in r2.json() if i["id"] == TestIncidents.created_id]
        assert match and match[0]["verifications"] == 1
        after = client.get(f"{API}/users/{verifier_device_id}").json()["points"]
        assert after == before + 2

    def test_verify_incident_not_found(self, client, verifier_device_id):
        r = client.post(
            f"{API}/incidents/nonexistent-{uuid.uuid4().hex}/verify",
            params={"device_id": verifier_device_id},
        )
        assert r.status_code == 404

    def test_delete_incident_cleanup(self, client, device_id):
        assert TestIncidents.created_id
        r = client.delete(
            f"{API}/incidents/{TestIncidents.created_id}",
            params={"device_id": device_id},
        )
        assert r.status_code == 200


# ---------------- Search (Nominatim) ----------------
class TestSearch:
    def test_search_times_square(self, client):
        r = client.get(f"{API}/search", params={"q": "times square"}, timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "results" in data
        assert len(data["results"]) > 0
        first = data["results"][0]
        assert "lat" in first and "lng" in first and "name" in first and "address" in first
        # Times Square should be in New York
        assert -75 < first["lng"] < -73
        assert 40 < first["lat"] < 41


# ---------------- Route (OSRM) ----------------
class TestRoute:
    def test_route_nyc(self, client):
        # Route from Times Square to Central Park
        r = client.get(
            f"{API}/route",
            params={
                "from_lat": 40.7580,
                "from_lng": -73.9855,
                "to_lat": 40.7829,
                "to_lng": -73.9654,
            },
            timeout=200,
        )
        if r.status_code == 502:
            pytest.skip(f"OSRM demo server unavailable: {r.text}")
        assert r.status_code == 200, r.text
        data = r.json()
        assert "routes" in data
        assert len(data["routes"]) > 0
        route = data["routes"][0]
        assert route["distance_m"] > 0
        assert route["duration_s"] > 0
        assert isinstance(route["geometry"], list)
        assert len(route["geometry"]) > 1
        # First coord should be [lng, lat] pair
        assert len(route["geometry"][0]) == 2
        assert isinstance(route["steps"], list)
        assert len(route["steps"]) > 0
        step = route["steps"][0]
        assert "instruction" in step
        assert isinstance(step["instruction"], str) and len(step["instruction"]) > 0
