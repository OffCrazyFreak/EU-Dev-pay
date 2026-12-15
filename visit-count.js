"use strict";

// Anonymous visit counting with PostHog in cookieless mode: nothing is stored in the browser, so there is no banner.
// Events app.js sends by name, with the only properties each may carry:
//   city_opened             { city, country, chart }
//   level_toggled           { level, shown }
//   country_filter_changed  { action, countries_shown, country, shown }
//   target_changed          { target }
//   chart_sorted            { chart, order }
// posthog-js adds clicks, heatmaps, dead clicks, page leaves and web vitals. Page views are sent from here, one per view.
window.visitCount = (() => {
  // The project token is public by design: it can only send events, never read them.
  const TOKEN = "phc_naPWiPpTHBPFkX68y7dwMXY7T36T3HRjCrFjbQYy2Ta9";
  const SDK_URL = "https://eu-assets.i.posthog.com/static/1.455.4/array.js";
  const SDK_HASH = "sha384-uD39aaReHUMVo/NQRsABt54T55SvOYesui3y7gvvX4terraNv2ydc4p1JKtTvxAK";
  const QUEUE_LIMIT = 20;
  // A Cloudflare Worker that answers with the visitor's country (two letters) and never the IP address; see worker/visitor-country.js.
  const COUNTRY_URL = "https://visitor-country.jj-trips.workers.dev/";
  const COUNTRY_TIMEOUT_MS = 1000;
  const REFERRER_KEYS = ["$referrer", "$session_entry_referrer", "$initial_referrer"];

  const queue = [];
  let client = null;
  let currentView = null;
  let country = null;

  // Only the live site counts: never localhost, a file opened from disk, or a browser sending Global Privacy Control.
  const allowed = () => location.protocol === "https:"
    && location.hostname === "offcrazyfreak.github.io"
    && location.pathname.startsWith("/EU-Dev-pay/")
    && navigator.globalPrivacyControl !== true;

  // #method is a view; the other hashes only follow the scroll position, and query strings carry nothing the page reads.
  function cleanUrl(value) {
    try {
      const url = new URL(value);
      return url.origin + url.pathname + (url.origin === location.origin && url.hash === "#method" ? url.hash : "");
    } catch {
      return value;
    }
  }

  function cleanValue(value) {
    if (typeof value === "string") return /^https?:\/\//i.test(value) ? cleanUrl(value) : value;
    if (Array.isArray(value)) return value.map(cleanValue);
    if (!value || typeof value !== "object") return value;

    const result = {};

    for (const [key, inner] of Object.entries(value)) {
      const cleanKey = cleanValue(key);
      const cleanInner = cleanValue(inner);
      const earlier = result[cleanKey];

      // Heatmap samples are keyed by address, so two cleaned keys can collide and their lists must be joined.
      result[cleanKey] = Array.isArray(earlier) && Array.isArray(cleanInner) ? [...earlier, ...cleanInner] : cleanInner;
    }

    return result;
  }

  function originOnly(value) {
    try {
      const { origin, protocol, host } = new URL(value);
      // Apps such as android-app://package/path have no origin in the URL standard.
      return origin === "null" ? `${protocol}//${host}` : origin;
    } catch {
      return value;
    }
  }

  // Runs on every event before it leaves the browser. utm tags stay: posthog-js sends them as their own properties.
  function scrub(event) {
    if (!event || !allowed()) return null;

    const properties = cleanValue(event.properties);

    for (const key of REFERRER_KEYS) {
      if (typeof properties[key] === "string") properties[key] = originOnly(properties[key]);
    }

    // Clicked links are written into one long string, so their query and hash need their own pass.
    if (typeof properties.$elements_chain === "string") {
      properties.$elements_chain = properties.$elements_chain.replace(/(href="https?:\/\/[^"?#]*)[?#][^"]*"/g, '$1"');
    }

    if (country) properties.$geoip_country_code = country;

    properties.view ||= String(properties.$current_url).endsWith("#method") ? "method" : "charts";

    // A queued page view can be sent after the address changed, so its address comes from its view.
    if (event.event === "$pageview") {
      properties.$current_url = location.origin + location.pathname + (properties.view === "method" ? "#method" : "");
    }

    event.properties = properties;
    return event;
  }

  // PostHog cannot look up a country in cookieless mode (it removes the IP first), so every event carries the one found here. A slow or failed lookup only leaves the country out.
  async function lookUpCountry() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), COUNTRY_TIMEOUT_MS);

    try {
      const response = await fetch(COUNTRY_URL, { cache: "no-store", credentials: "omit", signal: controller.signal });
      const body = await response.json();

      return /^[A-Z]{2}$/.test(body.country) ? body.country : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function track(name, props) {
    if (!allowed()) return;

    if (client) client.capture(name, props);
    else if (queue.length < QUEUE_LIMIT) queue.push([name, props]);
  }

  function view(name) {
    if (name === currentView) return;

    currentView = name;
    track("$pageview", { view: name });
  }

  function start() {
    window.posthog.init(TOKEN, {
      api_host: "https://eu.i.posthog.com",
      ui_host: "https://eu.posthog.com",
      defaults: "2026-08-30",
      // These defaults drop every hash, which would merge #method into the charts; cleanUrl keeps only that one.
      disable_capture_url_hashes: false,
      cookieless_mode: "always",
      person_profiles: "never",
      capture_pageview: false,
      capture_pageleave: true,
      autocapture: true,
      capture_heatmaps: true,
      capture_dead_clicks: true,
      capture_performance: { web_vitals: true, network_timing: false },
      mask_personal_data_properties: true,
      capture_exceptions: false,
      disable_session_recording: true,
      disable_surveys: true,
      logs: { captureConsoleLogs: false },
      advanced_disable_flags: true,
      // The scripts the SDK loads later come from the same release and are checked against its built-in hashes.
      strict_script_versioning: true,
      require_subresource_integrity: true,
      before_send: scrub
    });

    client = window.posthog;
    queue.splice(0).forEach(([name, props]) => client.capture(name, props));
  }

  if (allowed()) {
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.integrity = SDK_HASH;
    script.crossOrigin = "anonymous";
    script.onload = async () => {
      country = await lookUpCountry();
      start();
    };
    document.head.append(script);
  }

  return { track, view };
})();
