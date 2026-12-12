"""Bundle data/*.json into data.js so the page works on GitHub Pages and when opened from disk."""

import hashlib
import json
import re
from pathlib import Path

from public_wording import public_text

ROOT = Path(__file__).parent

# Whether a file's gross pay already includes the bonus (True) or is base pay before it (False).
# Every data file must be listed, so a new file cannot silently get the wrong answer.
GROSS_INCLUDES_BONUS = {
    "at-de-ie.json": False,
    "baltic-is-li.json": False,
    "ch-lu.json": False,
    "dk-nl.json": True,
    "fr.json": False,
    "hr-hu-sk.json": False,
    "nordics-be-ee.json": False,
    "south-cee.json": True,
    "south-east.json": False,
}

LEVELS = ("junior", "mid", "senior")

ENGLISH_ONLY_LEVELS = ("common", "some", "rare")

ASSETS = ("style.css", "data.js", "visit-count.js", "app.js", "favicon.svg", "favicon-32.png", "apple-touch-icon.png")

def base_salary(city: dict, includes_bonus: bool) -> dict:
    if not includes_bonus:
        return {level: city["gross_yearly"][level] for level in LEVELS}

    return {
        level: round(city["gross_yearly"][level] / (1 + city["bonus_rate"][level]))
        for level in LEVELS
    }


def load_language_needs() -> dict:
    needs = json.loads((ROOT / "data" / "_languages.json").read_text(encoding="utf-8"))

    for need in needs:
        if need["english_only"] not in ENGLISH_ONLY_LEVELS:
            raise SystemExit(f"{need['city']}: english_only must be one of {ENGLISH_ONLY_LEVELS}")

    return {(need["country"], need["city"]): need for need in needs}


def reddit_summary(need: dict) -> dict | None:
    if not need["reddit_note"]:
        return None

    threads = [{"label": f"{t['subreddit']}: {t['title']}", "url": t["url"]} for t in need["reddit_threads"]]

    return {"note": need["reddit_note"], "threads": threads}


def main() -> None:
    cities = []
    language_needs = load_language_needs()

    for path in sorted((ROOT / "data").glob("[!_]*.json")):
        if path.name not in GROSS_INCLUDES_BONUS:
            raise SystemExit(f"{path.name} is not listed in GROSS_INCLUDES_BONUS: say whether its gross pay includes the bonus")

        includes_bonus = GROSS_INCLUDES_BONUS[path.name]

        for city in json.loads(path.read_text(encoding="utf-8")):
            city["base_yearly"] = base_salary(city, includes_bonus)

            need = language_needs.pop((city["country"], city["city"]), None)

            if need is None:
                raise SystemExit(f"{city['city']} has no entry in data/_languages.json")

            city["language_need"] = {
                **{key: need[key] for key in ("first", "second", "english_only", "note", "confidence")},
                "sources": [{"label": source["title"], "url": source["url"]} for source in need["sources"]],
                "reddit": reddit_summary(need),
            }
            city.pop("language", None)

            for field in ("tax_regime_note", "commute_note", "notes"):
                city[field] = public_text(city.get(field))

            cities.append(city)

    if language_needs:
        raise SystemExit(f"data/_languages.json has entries for unknown cities: {sorted(language_needs)}")

    payload = json.dumps(cities, ensure_ascii=False, indent=1)
    (ROOT / "data.js").write_text("window.CITIES = " + payload + ";\n", encoding="utf-8")

    print(f"wrote data.js with {len(cities)} cities")

    stamp_asset_versions()


# GitHub Pages lets browsers reuse files for 10 minutes, so a new index.html could run with an old style.css.
def stamp_asset_versions() -> None:
    index = ROOT / "index.html"
    html = index.read_text(encoding="utf-8")

    for name in ASSETS:
        version = hashlib.sha256((ROOT / name).read_bytes()).hexdigest()[:10]
        html = re.sub(rf'"{re.escape(name)}(\?v=\w+)?"', f'"{name}?v={version}"', html)

    index.write_text(html, encoding="utf-8")
    print("stamped asset versions in index.html")


if __name__ == "__main__":
    main()
