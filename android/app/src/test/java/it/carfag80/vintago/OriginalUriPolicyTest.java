package it.carfag80.vintago;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class OriginalUriPolicyTest {
    @Test public void recognizesMediaStoreAuthority() {
        assertTrue(OriginalUriPolicy.isMediaStoreAuthority("media"));
        assertFalse(OriginalUriPolicy.isMediaStoreAuthority("com.android.externalstorage.documents"));
    }

    @Test public void resolvesPhotoPickerMediaId() {
        assertTrue(OriginalUriPolicy.isPhotoPickerAuthority(
                "com.android.providers.media.photopicker"));
        assertEquals("11290", OriginalUriPolicy.mediaIdFromPickerPath(
                "/picker/0/com.android.providers.media.photopicker/media/11290"));
        assertNull(OriginalUriPolicy.mediaIdFromPickerPath("/picker/0/media"));
    }

    @Test public void extractsImageMediaId() {
        assertEquals("12345", OriginalUriPolicy.mediaIdFromDocumentId("image:12345"));
        assertNull(OriginalUriPolicy.mediaIdFromDocumentId("video:12345"));
        assertNull(OriginalUriPolicy.mediaIdFromDocumentId(null));
    }
}
