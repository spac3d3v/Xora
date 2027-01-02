//! Thumbnails and app icons, drawn by the same Windows shell that Explorer uses.
use crate::util::{text, Result};
use base64::Engine;
use std::collections::HashMap;
use std::sync::Mutex;
use windows::core::HSTRING;
use windows::Win32::Foundation::SIZE;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::Shell::*;

#[derive(Default)]
pub struct Images(Mutex<HashMap<String, String>>);

impl Images {
    /// `target` is a path or a shell:AppsFolder name that the caller has already checked.
    pub fn get(&self, target: &str, stamp: u64, size: i32) -> Result<String> {
        let key = format!("{size}|{stamp}|{target}");
        if let Some(hit) = self.0.lock().ok().and_then(|c| c.get(&key).cloned()) {
            return Ok(hit);
        }
        let url = render(target, size)?;
        if let Ok(mut cache) = self.0.lock() {
            if cache.len() >= 600 {
                cache.clear(); // keeps memory bounded
            }
            cache.insert(key, url.clone());
        }
        Ok(url)
    }
}

fn render(target: &str, size: i32) -> Result<String> {
    unsafe {
        let factory: IShellItemImageFactory =
            SHCreateItemFromParsingName(&HSTRING::from(target), None).map_err(text("No preview"))?;
        let bitmap = factory
            .GetImage(SIZE { cx: size, cy: size }, SIIGBF_BIGGERSIZEOK)
            .map_err(text("No preview"))?;
        let pixels = read_pixels(bitmap);
        let _ = DeleteObject(bitmap.into());
        let (width, height, rgba) = pixels?;
        let mut png_bytes = Vec::new();
        {
            let mut encoder = png::Encoder::new(&mut png_bytes, width, height);
            encoder.set_color(png::ColorType::Rgba);
            encoder.set_depth(png::BitDepth::Eight);
            // The picture never leaves this PC, so speed matters more than size.
            encoder.set_compression(png::Compression::Fast);
            let mut writer = encoder.write_header().map_err(text("No preview"))?;
            writer.write_image_data(&rgba).map_err(text("No preview"))?;
        }
        Ok(format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(png_bytes)))
    }
}

unsafe fn read_pixels(bitmap: HBITMAP) -> Result<(u32, u32, Vec<u8>)> {
    let mut info = BITMAP::default();
    let wanted = std::mem::size_of::<BITMAP>() as i32;
    if GetObjectW(bitmap.into(), wanted, Some(&mut info as *mut _ as *mut _)) == 0 {
        return Err("No preview".into());
    }
    let (w, h) = (info.bmWidth, info.bmHeight.abs());
    if w <= 0 || h <= 0 || w > 4096 || h > 4096 {
        return Err("No preview".into());
    }
    let mut header = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: w,
            biHeight: -h, // top down
            biPlanes: 1,
            biBitCount: 32,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut data = vec![0u8; (w * h * 4) as usize];
    let dc = CreateCompatibleDC(None);
    let lines = GetDIBits(dc, bitmap, 0, h as u32, Some(data.as_mut_ptr() as *mut _), &mut header, DIB_RGB_COLORS);
    let _ = DeleteDC(dc);
    if lines == 0 {
        return Err("No preview".into());
    }
    let opaque = data.chunks_exact(4).all(|p| p[3] == 0); // no alpha channel at all
    for p in data.chunks_exact_mut(4) {
        p.swap(0, 2); // BGRA to RGBA
        if opaque {
            p[3] = 255;
        } else if p[3] > 0 && p[3] < 255 {
            let a = u16::from(p[3]);
            for c in &mut p[..3] {
                *c = (u16::from(*c) * 255 / a).min(255) as u8;
            }
        }
    }
    Ok((w as u32, h as u32, data))
}
