package vn.grabmefood.admin;

import java.awt.image.BufferedImage;
import java.io.*;
import java.util.Locale;
import javax.imageio.*;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

/**
 * Local PNG/JPEG decoder and sanitizer, without a paid image API or new package.
 * Limits are supplied by the future upload policy, never inferred from a MIME
 * header or the Free plan's maximum upload size.
 */
public final class CatalogImageValidator {
    public record Image(byte[] bytes, String contentType, int width, int height) {
        public Image { bytes = bytes.clone(); }
        @Override public byte[] bytes() { return bytes.clone(); }
    }

    private final int maxBytes;
    private final long maxPixels;

    public CatalogImageValidator(int maxBytes, long maxPixels) {
        // Free-tier platform ceiling, not the product's chosen per-image limit.
        if (maxBytes <= 0 || maxBytes > 50_000_000
            || maxPixels <= 0 || maxPixels > Integer.MAX_VALUE) throw new IllegalArgumentException();
        this.maxBytes = maxBytes; this.maxPixels = maxPixels;
    }

    /** Does not close the caller-owned input. Reads at most maxBytes + 1. */
    public Image validate(InputStream source, String declaredType) {
        if (source == null || (!"image/png".equals(declaredType) && !"image/jpeg".equals(declaredType)))
            throw new InvalidImage();
        try {
            byte[] input = source.readNBytes(maxBytes + 1);
            if (input.length == 0 || input.length > maxBytes) throw new InvalidImage();
            try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(input))) {
                var readers = ImageIO.getImageReaders(stream);
                if (!readers.hasNext()) throw new InvalidImage();
                ImageReader reader = readers.next();
                try {
                    String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                    if (!format.equals("png") && !format.equals("jpeg")) throw new InvalidImage();
                    if (!declaredType.equals("image/" + format)) throw new InvalidImage();
                    reader.setInput(stream, true, true);
                    int width = reader.getWidth(0), height = reader.getHeight(0);
                    if (width <= 0 || height <= 0 || (long) width * height > maxPixels) throw new InvalidImage();
                    boolean[] warning = {false};
                    reader.addIIOReadWarningListener((ignored, message) -> warning[0] = true);
                    BufferedImage decoded = reader.read(0);
                    if (decoded == null || warning[0]) throw new InvalidImage();
                    var clean = new BufferedImage(width, height,
                        format.equals("png") ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB);
                    var graphics = clean.createGraphics();
                    try { graphics.drawImage(decoded, 0, 0, null); }
                    finally { graphics.dispose(); }
                    byte[] encoded = encode(clean, format);
                    return new Image(encoded, declaredType, width, height);
                } finally { reader.dispose(); }
            }
        } catch (IOException | RuntimeException e) {
            // No raw decoder messages, file contents, URLs or causes in responses.
            throw new InvalidImage();
        }
    }

    private byte[] encode(BufferedImage image, String format) throws IOException {
        var writers = ImageIO.getImageWritersByFormatName(format);
        if (!writers.hasNext()) throw new InvalidImage();
        ImageWriter writer = writers.next();
        var bytes = new ByteArrayOutputStream() {
            @Override public synchronized void write(int value) {
                if (count >= maxBytes) throw new InvalidImage();
                super.write(value);
            }
            @Override public synchronized void write(byte[] value, int offset, int length) {
                if ((long) count + length > maxBytes) throw new InvalidImage();
                super.write(value, offset, length);
            }
        };
        try (var output = new MemoryCacheImageOutputStream(bytes)) {
            writer.setOutput(output);
            writer.write(null, new IIOImage(image, null, null), null);
            output.flush();
        } finally { writer.dispose(); }
        return bytes.toByteArray();
    }

    public static final class InvalidImage extends RuntimeException {
        public InvalidImage() { super("Invalid or oversized image"); }
    }
}
