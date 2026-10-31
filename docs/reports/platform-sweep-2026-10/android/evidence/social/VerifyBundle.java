import java.io.InputStream;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.HashSet;
import java.util.jar.JarFile;

// Read-only signature coverage. Consume every payload byte to trigger JarVerifier.
// Print counts and certificate fingerprints only, never subject/alias or key material.
class VerifyBundle {
  public static void main(String[] args) throws Exception {
    int payloads = 0, unsigned = 0;
    var fingerprints = new HashSet<String>();
    try (var jar = new JarFile(args[0], true)) {
      var entries = jar.entries();
      byte[] buffer = new byte[65536];
      while (entries.hasMoreElements()) {
        var entry = entries.nextElement();
        if (entry.isDirectory() || entry.getName().startsWith("META-INF/")) continue;
        try (InputStream input = jar.getInputStream(entry)) {
          while (input.read(buffer) != -1) { /* full stream verification */ }
        }
        payloads++;
        var signers = entry.getCodeSigners();
        if (signers == null || signers.length == 0) { unsigned++; continue; }
        for (var signer : signers) {
          var certificate = signer.getSignerCertPath().getCertificates().get(0);
          fingerprints.add(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded())));
        }
      }
    }
    if (unsigned != 0 || fingerprints.size() != 1 || payloads == 0) throw new IllegalStateException("Signature coverage failed");
    System.out.println("{\"payloadEntries\":" + payloads + ",\"unsignedPayloadEntries\":" + unsigned + ",\"signerSha256\":\"" + fingerprints.iterator().next() + "\"}");
  }
}
