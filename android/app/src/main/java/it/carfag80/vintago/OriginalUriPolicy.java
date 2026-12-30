package it.carfag80.vintago;

/** Pure decision helper kept separate so the original-photo policy is unit-testable. */
final class OriginalUriPolicy {
    private OriginalUriPolicy() { }

    static boolean isMediaStoreAuthority(String authority) {
        return "media".equals(authority);
    }

    static boolean isPhotoPickerAuthority(String authority) {
        return authority != null && authority.endsWith(".photopicker");
    }

    static String mediaIdFromPickerPath(String path) {
        if (path == null) return null;
        String[] parts = path.split("/");
        for (int i = parts.length - 1; i > 0; i--) {
            if ("media".equals(parts[i - 1]) && parts[i].matches("[0-9]+")) return parts[i];
        }
        return null;
    }

    static String mediaIdFromDocumentId(String documentId) {
        if (documentId == null) return null;
        String[] parts = documentId.split(":", 2);
        if (parts.length == 2 && "image".equals(parts[0]) && !parts[1].isEmpty()) return parts[1];
        return null;
    }
}
