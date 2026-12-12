#!/usr/bin/env bash
# This identity is intentionally public. Only use it with the isolated test package.
set -euo pipefail
input=${1:?Pass the APK to sign}
output=${2:?Pass the destination APK}
tools="${ANDROID_HOME:?}/build-tools/37.0.0"
package=$("$tools/aapt" dump badging "$input" | sed -n "s/^package: name='\([^']*\)'.*/\1/p")
if [[ "$package" != io.github.danzig666.devmanager.test ]]; then
  echo "Refusing to sign package $package with the public test key" >&2
  exit 1
fi
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
base='https://android.googlesource.com/platform/build/+/refs/tags/android-14.0.0_r1/target/product/security'
for file in testkey.pk8 testkey.x509.pem; do
  curl -fsSL --retry 3 "$base/$file?format=TEXT" | base64 --decode > "$dir/$file"
done
(cd "$dir" && sha256sum --check <<'HASHES'
495675d32e89a149d5abe191f4e9c0e218b9068714e9b53a7c91e164a0741a23  testkey.pk8
a4384ba815b9499a5ce349b4e33c1755278873fe2eac150a068823f526e6dbde  testkey.x509.pem
HASHES
)
"$tools/apksigner" sign --key "$dir/testkey.pk8" --cert "$dir/testkey.x509.pem" --out "$output" "$input"
"$tools/apksigner" verify --verbose --print-certs "$output"
"$tools/zipalign" -c -P 16 4 "$output"
(cd "$(dirname "$output")" && sha256sum "$(basename "$output")" > "$(basename "$output").sha256")
