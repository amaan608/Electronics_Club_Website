// Preloaded with `node --require` in the Dockerfile. The campus network drops the larger
// post-quantum TLS handshake Node sends by default, so outgoing HTTPS connections hang.
// Offer only the classic key exchanges, as src/lib/db.ts does for MongoDB.
require("node:tls").DEFAULT_ECDH_CURVE = "X25519:prime256v1:secp384r1";
