import { upload } from "@vercel/blob/client";

window.pustakalayaBlobUpload = async (file, kind) => {
  const folder = {
    cover: "covers",
    pdf: "pdfs",
    achievement: "achievements",
  }[kind];
  if (!folder) throw new Error("Unsupported upload type.");

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const result = await upload(
    `pustakalaya/${folder}/${crypto.randomUUID()}-${safeName}`,
    file,
    {
      access: "private",
      handleUploadUrl: "/api/admin/blob-upload",
      clientPayload: JSON.stringify({ kind }),
    }
  );
  return result.pathname;
};
