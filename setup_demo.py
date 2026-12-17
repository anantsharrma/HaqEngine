"""Generate local secrets once. Never print the private key or overwrite existing configuration."""

from base64 import urlsafe_b64encode
import os, secrets
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization as s


def b64(data):
    return urlsafe_b64encode(data).decode().rstrip("=")


if __name__ == "__main__":
    key = ec.generate_private_key(ec.SECP256R1())
    private = b64(
        key.private_bytes(s.Encoding.DER, s.PrivateFormat.PKCS8, s.NoEncryption())
    )
    public = b64(
        key.public_key().public_bytes(s.Encoding.X962, s.PublicFormat.UncompressedPoint)
    )
    with os.fdopen(
        os.open(".env", os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w"
    ) as f:
        f.write(
            f"ADMIN_TOKEN={secrets.token_urlsafe(36)}\nVAPID_PRIVATE={private}\nVAPID_PUBLIC={public}\nVAPID_CONTACT=\nGEMINI_API_KEY=\nMONITOR=0\n"
        )
    print("Created .env. Set VAPID_CONTACT to your mailto: address to enable push.")
