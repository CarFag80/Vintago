package it.carfag80.vintago;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** Pure permission-flow decisions, kept separate for unit tests. */
final class PermissionPolicy {
    private PermissionPolicy() { }

    static List<String> missing(List<String> wanted, Set<String> granted) {
        List<String> missing = new ArrayList<>();
        for (String permission : wanted) {
            if (!granted.contains(permission)) missing.add(permission);
        }
        return missing;
    }

    /**
     * ACCESS_MEDIA_LOCATION is only useful once media access itself is
     * granted. If Android grants the photos in the first dialog but not the
     * media-location permission bundled with it, request that permission on
     * its own before opening the picker.
     */
    static boolean needsMediaLocationRetry(
            String mediaPermission,
            String mediaLocationPermission,
            Set<String> granted,
            boolean retryAlreadyAttempted) {
        return !retryAlreadyAttempted
                && mediaLocationPermission != null
                && granted.contains(mediaPermission)
                && !granted.contains(mediaLocationPermission);
    }
}
