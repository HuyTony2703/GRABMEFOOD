package vn.grabmefood.admin;

import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CatalogImageValidatorTest {
    private byte[] image(String format, int width, int height) throws IOException {
        var output = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), format, output));
        return output.toByteArray();
    }

    @Test void acceptsAndReencodesRealPngAndJpeg() throws Exception {
        var validator = new CatalogImageValidator(100_000, 100);
        for (String format : new String[]{"png", "jpeg"}) {
            var result = validator.validate(new ByteArrayInputStream(image(format, 3, 2)), "image/" + format);
            assertEquals("image/" + format, result.contentType());
            assertEquals(3, result.width()); assertEquals(2, result.height());
            assertNotNull(ImageIO.read(new ByteArrayInputStream(result.bytes())));
        }
    }

    @Test void rejectsHtmlSvgAndFalseMimeClaims() {
        var validator = new CatalogImageValidator(10_000, 100);
        for (String text : new String[]{"<html>not an image</html>", "<svg/>"}) {
            assertThrows(CatalogImageValidator.InvalidImage.class,
                () -> validator.validate(new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)), "image/png"));
        }
    }

    @Test void actualFormatMustMatchDeclaredMime() throws Exception {
        var validator = new CatalogImageValidator(100_000, 100);
        byte[] png = image("png", 3, 2);
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> validator.validate(new ByteArrayInputStream(png), "image/jpeg"));
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> validator.validate(new ByteArrayInputStream(png), "image/svg+xml"));
    }

    @Test void checksPixelsBeforeDecodingFullImage() throws Exception {
        var validator = new CatalogImageValidator(100_000, 5);
        byte[] png = image("png", 3, 2);
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> validator.validate(new ByteArrayInputStream(png), "image/png"));
    }

    @Test void inputLimitReadsAtMostOneByteBeyondLimit() {
        var validator = new CatalogImageValidator(32, 100);
        var consumed = new java.util.concurrent.atomic.AtomicInteger();
        InputStream endless = new InputStream() {
            @Override public int read() { consumed.incrementAndGet(); return 1; }
        };
        assertThrows(CatalogImageValidator.InvalidImage.class, () -> validator.validate(endless, "image/png"));
        assertEquals(33, consumed.get());
    }

    @Test void rejectsEmptyAndTruncatedData() throws Exception {
        var validator = new CatalogImageValidator(100_000, 100);
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> validator.validate(new ByteArrayInputStream(new byte[0]), "image/png"));
        byte[] png = image("png", 3, 2);
        assertThrows(CatalogImageValidator.InvalidImage.class,
            () -> validator.validate(new ByteArrayInputStream(Arrays.copyOf(png, 20)), "image/png"));
    }

    @Test void reencodingDropsAppendedPayloadAndReturnsDefensiveBytes() throws Exception {
        var validator = new CatalogImageValidator(100_000, 100);
        byte[] png = image("png", 3, 2);
        byte[] tail = "<script>fixture-payload</script>".getBytes(StandardCharsets.UTF_8);
        byte[] combined = Arrays.copyOf(png, png.length + tail.length);
        System.arraycopy(tail, 0, combined, png.length, tail.length);
        var result = validator.validate(new ByteArrayInputStream(combined), "image/png");
        assertFalse(new String(result.bytes(), StandardCharsets.ISO_8859_1).contains("fixture-payload"));
        byte first = result.bytes()[0];
        byte[] copy = result.bytes(); copy[0] = 0;
        assertEquals(first, result.bytes()[0]);
    }

    @Test void malformedStreamDoesNotExposeUnderlyingError() {
        var validator = new CatalogImageValidator(100_000, 100);
        InputStream broken = new InputStream() {
            @Override public int read() throws IOException { throw new IOException("private-source"); }
        };
        var error = assertThrows(CatalogImageValidator.InvalidImage.class, () -> validator.validate(broken, "image/png"));
        assertFalse(error.toString().contains("private-source"));
        assertNull(error.getCause());
    }

    @Test void invalidLimitsCannotEnableUnboundedReads() {
        assertThrows(IllegalArgumentException.class, () -> new CatalogImageValidator(0, 100));
        assertThrows(IllegalArgumentException.class, () -> new CatalogImageValidator(Integer.MAX_VALUE, 100));
        assertThrows(IllegalArgumentException.class, () -> new CatalogImageValidator(100, 0));
    }
}
