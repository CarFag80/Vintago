package it.carfag80.vintago;

/** Pure decision helper: Gallery and Files must stay separate in the APK. */
final class PickerPolicy {
    private PickerPolicy() { }

    static boolean isGallery(String[] acceptTypes) {
        if (acceptTypes == null) return false;
        boolean image = false;
        for (String accept : acceptTypes) {
            if (accept == null) continue;
            String value = accept.trim().toLowerCase();
            if ("*/*".equals(value)) return false;
            if (value.startsWith("image/")) image = true;
        }
        return image;
    }
}
