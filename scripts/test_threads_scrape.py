"""scripts/threads_scrape.py 的解析與篩選測試（不連網、不需要 Playwright）。

    uv run python -m unittest scripts/test_threads_scrape.py
"""

from __future__ import annotations

import json
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import threads_scrape as ts  # noqa: E402

NOW = datetime(2026, 12, 13, tzinfo=timezone.utc)
CFG = {"min_text_length": 10, "min_likes": 5, "max_age_days": 45}


def item(pk: str, username: str, text: str, likes: int = 10, days_ago: int = 1, **post: object) -> dict:
    base = {
        "pk": pk,
        "id": f"{pk}_999",
        "code": f"C{pk}",
        "user": {"username": username},
        "caption": {"text": text},
        "like_count": likes,
        "taken_at": int((NOW - timedelta(days=days_ago)).timestamp()),
        "text_post_app_info": {"direct_reply_count": 3},
    }
    base.update(post)
    return {"post": base}


def dataset(*threads: list[dict]) -> str:
    """模擬頁面內嵌的 ScheduledServerJS JSON：thread_items 藏在很深的地方。"""
    edges = [{"node": {"thread": {"thread_items": t}}} for t in threads]
    return json.dumps({"require": [["ScheduledServerJS", "handle", None, [{"__bbox": {"result": {"data": {"searchResults": {"edges": edges}}}}}]]]})


class ParsePostTest(unittest.TestCase):
    def test_fields(self) -> None:
        p = ts.parse_post(item("123", "walker", "台北散步路線", likes=42, carousel_media_count=4))
        assert p is not None
        self.assertEqual(p["post_id"], "123")
        self.assertEqual(p["url"], "https://www.threads.com/@walker/post/C123")
        self.assertEqual(p["like_count"], 42)
        self.assertEqual(p["reply_count"], 3)
        self.assertEqual(p["image_count"], 4)
        self.assertTrue(p["published_at"].startswith("2026-12-12"))

    def test_reply_count_from_cta_string(self) -> None:
        raw = item("1", "a", "x", text_post_app_info={})
        raw["view_replies_cta_string"] = "12 則回覆"
        self.assertEqual(ts.parse_post(raw)["reply_count"], 12)

    def test_missing_user_or_code_is_skipped(self) -> None:
        self.assertIsNone(ts.parse_post({"post": {"pk": "1", "code": "C1", "user": {}}}))
        self.assertIsNone(ts.parse_post({"post": {"pk": "1", "user": {"username": "a"}}}))
        self.assertIsNone(ts.parse_post({"nope": 1}))

    def test_single_image_and_no_image(self) -> None:
        one = ts.parse_post(item("1", "a", "x", image_versions2={"candidates": [{"url": "u"}]}))
        none = ts.parse_post(item("2", "a", "x"))
        self.assertEqual(one["image_count"], 1)
        self.assertEqual(none["image_count"], 0)


class DatasetTest(unittest.TestCase):
    def test_finds_nested_threads_and_skips_other_scripts(self) -> None:
        raw = dataset([item("1", "a", "主文"), item("2", "a", "續")], [item("3", "b", "另一篇")])
        threads = ts.posts_from_datasets(["{\"other\": 1}", "not json ScheduledServerJS thread_items", raw])
        self.assertEqual([[p["post_id"] for p in t] for t in threads], [["1", "2"], ["3"]])

    def test_author_continuation_only_keeps_author(self) -> None:
        thread = [ts.parse_post(i) for i in (
            item("1", "a", "Day1 行程"),
            item("2", "b", "好讚"),
            item("3", "a", "第二站：咖啡"),
            item("4", "a", "第三站：老街"),
        )]
        self.assertEqual(ts.author_continuation(thread, thread[0]), "第二站：咖啡\n\n第三站：老街")


class FilterTest(unittest.TestCase):
    def post(self, **kw: object) -> dict:
        p = ts.parse_post(item("1", "a", "這是一條很棒的台北散步路線喔", likes=10))
        p.update(kw)
        return p

    def test_candidate_rules(self) -> None:
        self.assertTrue(ts.is_candidate(self.post(), CFG, NOW))
        self.assertFalse(ts.is_candidate(self.post(text="太短"), CFG, NOW))
        self.assertFalse(ts.is_candidate(self.post(like_count=4), CFG, NOW))
        self.assertFalse(ts.is_candidate(self.post(published_at=None), CFG, NOW))
        old = (NOW - timedelta(days=46)).isoformat()
        self.assertFalse(ts.is_candidate(self.post(published_at=old), CFG, NOW))

    def test_account_must_match(self) -> None:
        self.assertTrue(ts.is_candidate(self.post(), CFG, NOW, ["散步"]))
        self.assertFalse(ts.is_candidate(self.post(), CFG, NOW, ["咖啡"]))

    def test_select_dedupes_and_sorts(self) -> None:
        a = {**self.post(), "post_id": "1", "like_count": 5, "query": "k1"}
        a2 = {**a, "query": "k2"}
        b = {**self.post(), "post_id": "2", "like_count": 50, "query": "k1"}
        c = {**self.post(), "post_id": "3", "like_count": 20, "query": "k1"}
        picked = ts.select_posts([a, a2, b, c], max_posts=2)
        self.assertEqual([p["post_id"] for p in picked], ["2", "3"])
        self.assertEqual(ts.select_posts([a, a2], 5)[0]["query"], "k1")

    def test_to_row_truncates(self) -> None:
        p = {**self.post(text="字" * 5000), "found_by": "search", "query": "台北 一日遊"}
        row = ts.to_row(p)
        self.assertEqual(len(row["text"]), ts.MAX_TEXT)
        self.assertEqual(row["thread_text"], "")
        self.assertEqual(set(row), {
            "post_id", "code", "url", "username", "text", "thread_text", "like_count",
            "reply_count", "published_at", "image_count", "found_by", "query",
        })


class RelatedTest(unittest.TestCase):
    def test_related_sorted_without_username(self) -> None:
        threads = [[ts.parse_post(i) for i in t] for t in (
            [item("1", "asker", "求推薦慶生餐廳")],
            [item("2", "secretname", "推 甲店\n很好吃", likes=1), item("3", "asker", "謝謝")],
            [item("4", "other", "乙店", likes=9)],
            [item("4", "other", "乙店", likes=9)],
        )]
        text = ts.related_texts(threads, threads[0][0])
        self.assertEqual(text, "【相關貼文】乙店\n【相關貼文】推 甲店 很好吃")
        self.assertNotIn("secretname", text)

    def test_expand_by_replies(self) -> None:
        posts = [{"post_id": "a", "reply_count": 1}, {"post_id": "b", "reply_count": 9}]
        pick = lambda cfg: [p["post_id"] for p in ts.expand_targets(posts, cfg)]  # noqa: E731
        self.assertEqual(pick({"expand_top": 1}), ["a"])
        self.assertEqual(pick({"expand_top": 1, "expand_by": "replies"}), ["b"])


class ConfigTest(unittest.TestCase):
    def test_real_config_respects_caps(self) -> None:
        for path in ts.CONFIGS.values():
            cfg = ts.load_config(path)
            self.assertLessEqual(len(cfg["keywords"]) + len(cfg["accounts"]), 6)
            self.assertLessEqual(cfg["expand_top"], 5)
            self.assertGreaterEqual(cfg["delay_seconds"][0], 10)
            self.assertFalse([k for k in cfg["keywords"] if " " in k])

    def test_urls(self) -> None:
        self.assertEqual(ts.profile_url("@abc"), "https://www.threads.net/@abc")
        self.assertIn("q=%E5%8F%B0%E5%8C%97", ts.search_url("台北"))
        self.assertIn("q=%E5%8F%B0%E5%8C%97%20%E6%95%A3%E6%AD%A5", ts.search_url("台北 散步"))
        self.assertTrue(ts.search_url("台北").endswith("serp_type=default"))
        self.assertTrue(ts.search_url("台北", "tags").endswith("serp_type=tags"))


if __name__ == "__main__":
    unittest.main()
