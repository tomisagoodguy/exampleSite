"""food_lists_build 的合併規則測試：uv run python -m unittest scripts/test_food_lists_build.py"""

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

_spec = importlib.util.spec_from_file_location("food_lists_build", Path(__file__).with_name("food_lists_build.py"))
assert _spec and _spec.loader
build = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build)

HOTEL = "台北市中山區中山北路二段39巷3號"


def entry(name: str, list_key: str, address: str = HOTEL, lat: float = 25.0541, **more: object) -> dict:
    return {"list_key": list_key, "edition": "", "name": name, "address": address, "lat": lat, "lng": 121.5242, **more}


def merge(*entries: dict) -> dict[str, set[str]]:
    shops = build.Shops()
    for e in entries:
        shops.add(e)
    return {s["name"]: {k for k, _ in s["awards"]} for s in shops.shops}


class SameShop(unittest.TestCase):
    def test_two_restaurants_in_one_hotel(self) -> None:
        got = merge(entry("Pierre Hermé", "sweet500", HOTEL + "1樓"), entry("晶華軒", "michelin", HOTEL + "3樓", 25.0543))
        self.assertEqual(got, {"Pierre Hermé": {"sweet500"}, "晶華軒": {"michelin"}})

    def test_branch_suffix_is_same_shop(self) -> None:
        got = merge(entry("富錦樹台菜香檳", "michelin"), entry("富錦樹台菜香檳 敦北店", "plate500"))
        self.assertEqual(list(got.values()), [{"michelin", "plate500"}])

    def test_one_letter_name_is_not_contained(self) -> None:
        self.assertEqual(len(merge(entry("A", "michelin"), entry("A Cut", "plate500"))), 2)

    def test_known_alias_is_same_shop(self) -> None:
        self.assertEqual(len(merge(entry("鄒記食鋪", "plate500"), entry("鄒記食舖", "jensen"))), 1)

    def test_aliases_belong_to_one_group(self) -> None:
        self.assertEqual(len(build.ALIAS), len({build.bare(n) for g in build.SAME_SHOP for n in g}))


class Cuisine(unittest.TestCase):
    def lookup(self, data: dict) -> dict[str, str]:
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "c.json"
            p.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            return build.load_cuisine(p)

    def build_michelin(self, name: str, *extra: dict) -> dict:
        """走完整的 load_jacksu：米其林名單只有這一家，其他名單放無關的店。"""
        with tempfile.TemporaryDirectory() as d:
            for key in build.LIST_KEYS:
                folder = Path(d) / key / "responses"
                folder.mkdir(parents=True)
                row = {"identifier": "1", "name": name if key == "michelin" else f"無關{key}", "lat": 25.04, "lng": 121.54, "country_flag": "tw"}
                (folder / "001.bin").write_text(json.dumps([row], ensure_ascii=False), encoding="utf-8")
            shops = build.Shops()
            for e in [*extra, *build.load_jacksu(Path(d), {}, {})]:
                shops.add(e)
            return next(s for s in shops.shops if any(k == "michelin" for k, _ in s["awards"]))

    def test_missing_cuisine_is_filled(self) -> None:
        shop = self.build_michelin("教父牛排")
        self.assertEqual((shop["cuisine"], shop["kinds"]), ("牛排館", {"western"}))

    def test_list_cuisine_wins(self) -> None:
        listed = entry("教父牛排", "plate500", "台北市中山區樂群三路58號", 25.04, cuisine="美式") | {"lng": 121.54, "edition": "2026"}
        self.assertEqual(self.build_michelin("教父牛排", listed)["cuisine"], "美式")

    def test_unknown_stays_empty(self) -> None:
        self.assertIsNone(self.build_michelin("查不到的店")["cuisine"])

    def test_entry_without_source_stops(self) -> None:
        with self.assertRaisesRegex(SystemExit, "某店"):
            self.lookup({"某店": {"cuisine": "法國菜"}})


if __name__ == "__main__":
    unittest.main()
