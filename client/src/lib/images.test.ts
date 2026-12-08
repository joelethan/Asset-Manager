import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cloudinaryUrl, isCloudinaryUrl, responsiveImage } from "./images";

const upload = "https://res.cloudinary.com/demo/image/upload/v1733650000/atom/schools/s1/logo.png";

describe("optimized images", () => {
  it("asks Cloudinary for auto format, auto quality and the displayed size", () => {
    assert.equal(
      cloudinaryUrl(upload, { width: 56, fit: "fit" }),
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_fit,w_56,h_56/v1733650000/atom/schools/s1/logo.png",
    );
  });

  it("photos are cropped around faces, with a 2x version for sharp screens", () => {
    const r = responsiveImage(upload, { width: 40, faces: true });
    assert.equal(r.src, "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_fill,g_face,w_40,h_40/v1733650000/atom/schools/s1/logo.png");
    assert.match(r.srcSet ?? "", /w_80,h_80.* 2x$/);
  });

  it("leaves other images alone", () => {
    assert.equal(isCloudinaryUrl("data:image/png;base64,AAA"), false);
    assert.deepEqual(responsiveImage("https://example.com/a.png", { width: 40 }), { src: "https://example.com/a.png" });
  });
});
