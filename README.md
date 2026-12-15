# EU dev pay vs cost of living

How much a software engineer keeps each month after tax, rent and everyday costs in 88 European cities, at junior, mid-level and senior pay.

Live page: https://offcrazyfreak.github.io/EU-Dev-pay/

The page has three charts: money left each month, the gross salary you need to keep €1,500 a month, and a per-city breakdown of where the money goes. Each city opens into its pay table, every cost, special tax rules and the sources behind the numbers.

## Data

City data lives in `data/*.json`, one file per group of countries. Money is in euros per month, except `gross_yearly`, which is per year. After editing a data file, `style.css`, `app.js` or `visit-count.js`, run the build. It bundles the data and stamps file versions into `index.html` so browsers never mix a new page with an old cached file:

```sh
python3 build-data.py
```

The figures were compiled on 2026-11-12 and are estimates, not offers. Junior pay and bonus rates rest on thin samples or assumptions. If you spot a wrong number, open an issue with a source.

## Analytics

The live site counts visits with PostHog (EU Cloud, project id 396518) in cookieless mode: nothing is stored in the browser, nobody is identified and there is no banner. Nothing is sent from localhost, from a file opened from disk, or from a browser with Global Privacy Control on. No proxy is set up, so ad blockers hide some visits.

Counted: page views (one per view, the charts or `#method`), clicks, heatmaps, dead clicks, page leaves and web vitals (page speed). Every event carries `view` (`charts` or `method`); break down by it to compare the two, because the path is the same for both. Query strings and hashes other than `#method` are cut from addresses, referrers keep only the site, and `utm_` campaign tags are kept. Every event also carries the visitor's country in `$geoip_country_code`, which fills the Countries table and the world map in Web analytics. Session replay, surveys, console logs and error capture are off.

| Event | Sent when | Properties |
| --- | --- | --- |
| `city_opened` | a city's details are opened | `city`, `country`, `chart` |
| `level_toggled` | junior, mid-level or senior is switched in the filter | `level`, `shown` |
| `country_filter_changed` | the country filter changes | `action` (`toggle`, `all`, `none`), `countries_shown`, and `country`, `shown` for a toggle |
| `target_changed` | the money-left target settles on a new value | `target` |
| `chart_sorted` | a chart's order is changed | `chart`, `order` |

The project token and the pinned SDK version with its checksum are at the top of `visit-count.js`. To add an event, list it in the comment there, call `track(name, props)` in `app.js`, add a row above and run the build. To update posthog-js, change the version in the address and take the matching `array.js` checksum from `https://eu-assets.i.posthog.com/static/<version>/integrity.json`.

The PostHog project needs "Cookieless tracking" set to stateless, or it drops every event.

PostHog removes the visitor IP before it looks up a location in cookieless mode, so it can never add a country itself ([PostHog/posthog#48660](https://github.com/PostHog/posthog/issues/48660), GeoIP returns null for cookieless events). `visit-count.js` therefore asks the Cloudflare Worker in `worker/visitor-country.js` for the country before PostHog starts and adds it to each event. The Worker answers with a two-letter code (or `null`) and never returns or stores the IP address; Cloudflare's free plan allows 100,000 requests a day, and beyond that events simply carry no country. If the lookup fails or takes longer than 1 second, events are sent without a country. Time zone (`$timezone`) is a separate property and is not used as a country.

To deploy the Worker again, upload `worker/visitor-country.js` as an ES module named `visitor-country` to a Cloudflare account and attach the custom domain `eu-dev-pay-geo.jakovjakovac.from.hr` to it. Its CORS header allows only the site's origin; change `SITE_ORIGIN` if the site moves. If PostHog fixes #48660, delete the Worker, `COUNTRY_URL`, `lookUpCountry` and the `$geoip_country_code` line in `visit-count.js`.

## Running locally

Open `index.html` in a browser. There is no build step besides `build-data.py`.
