package it.carfag80.vintago;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PickerPolicyTest {
    @Test public void imageAcceptOpensGallery() {
        assertTrue(PickerPolicy.isGallery(new String[]{"image/*"}));
    }

    @Test public void genericAcceptOpensFilesArchive() {
        assertFalse(PickerPolicy.isGallery(new String[]{"*/*"}));
        assertFalse(PickerPolicy.isGallery(new String[]{"image/*", "*/*"}));
        assertFalse(PickerPolicy.isGallery(null));
    }
}
