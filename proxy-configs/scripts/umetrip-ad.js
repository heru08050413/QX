// Surgical 0ms Umetrip (航旅纵横) splash ad blocker.
// Verified via Loon iOS 3.5.5 live capture: splash ads are delivered via
// POST https://sns.umetrip.com/gateway/api/umetrip/native with header rpid=1000019.
// All other rpid requests pass through untouched.
(function () {
  var headers = ($request && $request.headers) || {};
  var rpid = String(headers.rpid || headers.Rpid || headers.RPID || "").trim();
  if (rpid === "1000019") {
    $done({
      response: {
        status: 404,
        headers: { "Content-Type": "text/plain" },
        body: ""
      }
    });
    return;
  }
  $done({});
})();
