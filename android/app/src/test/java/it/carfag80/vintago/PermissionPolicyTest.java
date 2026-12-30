package it.carfag80.vintago;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

import org.junit.Test;

public class PermissionPolicyTest {
    @Test public void missingKeepsOnlyUngrantedPermissions() {
        Set<String> granted = new HashSet<>(Arrays.asList("photos"));
        assertEquals(
                Arrays.asList("media-location"),
                PermissionPolicy.missing(Arrays.asList("photos", "media-location"), granted));
    }

    @Test public void mediaLocationIsRetriedAfterPhotosAreGranted() {
        Set<String> granted = new HashSet<>(Arrays.asList("photos"));
        assertTrue(PermissionPolicy.needsMediaLocationRetry(
                "photos", "media-location", granted, false));
        assertFalse(PermissionPolicy.needsMediaLocationRetry(
                "photos", "media-location", granted, true));
    }

    @Test public void mediaLocationIsNotRetriedWhenAlreadyGranted() {
        Set<String> granted = new HashSet<>(Arrays.asList("photos", "media-location"));
        assertFalse(PermissionPolicy.needsMediaLocationRetry(
                "photos", "media-location", granted, false));
    }
}
