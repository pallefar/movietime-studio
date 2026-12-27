"""Offline regression checks for the Companion's no-render portrait sync."""
import io
import json
import unittest
import zipfile
from unittest.mock import Mock

from companion_cast_sync import CastError, DASHBOARD, PROJECT, STUDIO, StudioCast, front_key, video_settings


def member(slug, collection="series_canon"):
    return {"collection":collection, "character_slug":slug, "name":slug.title(),
            "r2_key":f"projects/{PROJECT}/characters/{collection}/{slug}.png", "project_id":PROJECT}


class CastSyncTests(unittest.TestCase):
    def test_collection_confinement(self):
        row = member("artist")
        other = member("artist", "feature_movie")
        self.assertEqual(front_key(row), row["r2_key"])
        self.assertEqual(front_key({**row, "r2_key":None,"series_r2_key":row["r2_key"]}), row["r2_key"])
        self.assertIsNone(front_key({**other,"r2_key":None,"series_r2_key":row["r2_key"]}))
        self.assertIsNone(front_key({**row,"project_id":"unrelated"}))
        for value in [other["r2_key"],"https://other.invalid/img.jpg",row["r2_key"]+"?redirect=1",
                      row["r2_key"].replace("artist.png","../artist.png"),row["r2_key"].replace(".png","_action.png")]:
            self.assertIsNone(front_key({**row,"r2_key":value}))

    def test_status_is_only_a_projection(self):
        row = {"category":"video", "providerId":"vivix_direct", "enabled":True, "hasKey":True,
               "defaultModel":"model-1", "lastTestMsg":"EXCLUDED", "keyPreview":"EXCLUDED"}
        self.assertEqual(video_settings([row]),[{"id":"vivix_direct","enabled":True,"model":"model-1","status":"KEY SAVED"}])
        self.assertFalse(video_settings([{**row,"hasKey":False},{**row,"category":"social"}]))
        self.assertEqual(video_settings([{**row,"providerId":"kling_direct"}])[0]["status"],"INCOMPLETE")
        self.assertEqual(video_settings([{**row,"defaultModel":"sk-EXCLUDED"}])[0]["model"],"")
        self.assertEqual(video_settings([{**row,"lastTestOk":False}])[0]["status"],"TEST FAILED")

    def test_no_render_routes_or_secret_transfers(self):
        c = StudioCast("PRIVATE_FIXTURE")
        c._client = Mock()
        origin = []
        people = [member(s) for s in ("first","next","last")]
        bodies = {STUDIO+DASHBOARD:json.dumps({"activeBrand":{"project_id":PROJECT},
                  "castProfiles":people,"providers":[],"jobs":["EXCLUDED"]}).encode()}
        for p in people:
            bodies[STUDIO+"/api/r2/object/"+p["r2_key"]]=b"\x89PNG\r\n\x1a\n"+p["name"].encode()
        def fake_open(req,timeout):
            self.assertEqual(req.get_method(),"GET")
            self.assertEqual(req.get_header("Authorization"),"Bearer PRIVATE_FIXTURE")
            origin.append(req.full_url)
            response=io.BytesIO(bodies[req.full_url])
            response.url=req.full_url
            response.status=200
            return response
        c._client.open.side_effect=fake_open
        c.load()
        with self.assertRaises(CastError):
            c._get("/api/workers/provider-creds",1024)
        with self.assertRaises(CastError):
            c.packet(["0","1","2"])
        for index in ("0","1","2"):
            c.portrait(index)
        with self.assertRaises(CastError):
            c.packet(["0","0","2"])
        raw=c.packet(["2","0","1"])
        self.assertEqual(origin,list(bodies))
        for banned in (b"PRIVATE_FIXTURE",b"EXCLUDED",b"r2_key",PROJECT.encode()):
            self.assertNotIn(banned,raw)
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            self.assertEqual(set(z.namelist()),{"cast.json","A.png","B.png","C.png"})
            self.assertTrue(z.read("A.png").endswith(b"Last"))
            self.assertEqual({s["number"]:"".join(s["roles"]) for s in json.loads(z.read("cast.json"))["shots"]},
                             {9:"ABC",10:"ABC",15:"AB",21:"AB"})


if __name__=="__main__":
    unittest.main()
