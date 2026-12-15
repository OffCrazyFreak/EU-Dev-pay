// Answers with the visitor's country and nothing else: the IP address is never read or returned.
const SITE_ORIGIN = "https://offcrazyfreak.github.io";

// Cloudflare uses XX for an unknown country and T1 for Tor.
const COUNTRY_CODE = /^(?!XX$|T1$)[A-Z]{2}$/;

export default {
  fetch(request) {
    if (request.method !== "GET") {
      return new Response(null, { status: 405, headers: { allow: "GET" } });
    }

    const country = request.cf?.country;

    return Response.json(
      { country: COUNTRY_CODE.test(country ?? "") ? country : null },
      {
        headers: {
          "access-control-allow-origin": SITE_ORIGIN,
          "cache-control": "no-store",
        },
      },
    );
  },
};
