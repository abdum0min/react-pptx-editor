/**
 * A minimal but genuinely well-formed PPTX, assembled part by part.
 *
 * Built rather than committed as a binary so the OOXML under test is readable
 * and reviewable in the diff. It exercises the parts the importer actually
 * reads: the slide size, the theme colour scheme, placeholder geometry
 * inherited from the layout, a styled text run, a rotated text box, an
 * autoshape filled from the theme, and an embedded picture.
 */

import JSZip from 'jszip';

/** Deck geometry, in EMU: 13.333in × 7.5in — i.e. 1280 × 720 CSS pixels. */
export const FIXTURE_EMU = { width: 12_192_000, height: 6_858_000 };
export const FIXTURE_PX = { width: 1280, height: 720 };

/** Theme accent1, referenced by the autoshape through `a:schemeClr`. */
export const FIXTURE_ACCENT = '#4472C4';
export const FIXTURE_BACKGROUND = '#FFF7E6';

/** 1×1 transparent PNG. */
const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const CONTENT_TYPES = `${XML}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
</Types>`;

const ROOT_RELS = `${XML}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`;

const PRESENTATION = `${XML}
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst><p:sldId id="256" r:id="rId2"/></p:sldIdLst>
  <p:sldSz cx="${FIXTURE_EMU.width}" cy="${FIXTURE_EMU.height}"/>
  <p:notesSz cx="${FIXTURE_EMU.height}" cy="${FIXTURE_EMU.width}"/>
</p:presentation>`;

const PRESENTATION_RELS = `${XML}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
</Relationships>`;

const THEME = `${XML}
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Fixture">
  <a:themeElements>
    <a:clrScheme name="Fixture">
      <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="44546A"/></a:dk2>
      <a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>
      <a:accent1><a:srgbClr val="${FIXTURE_ACCENT.slice(1)}"/></a:accent1>
      <a:accent2><a:srgbClr val="ED7D31"/></a:accent2>
    </a:clrScheme>
  </a:themeElements>
</a:theme>`;

/** Title placeholder geometry lives here, not on the slide. */
export const LAYOUT_TITLE_EMU = { x: 838_200, y: 365_125, cx: 10_515_600, cy: 1_325_563 };

const SLIDE_LAYOUT = `${XML}
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
             xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="title">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Title"/>
          <p:nvPr><p:ph type="title" idx="0"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm>
            <a:off x="${LAYOUT_TITLE_EMU.x}" y="${LAYOUT_TITLE_EMU.y}"/>
            <a:ext cx="${LAYOUT_TITLE_EMU.cx}" cy="${LAYOUT_TITLE_EMU.cy}"/>
          </a:xfrm>
        </p:spPr>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sldLayout>`;

const SLIDE_LAYOUT_RELS = `${XML}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

const SLIDE_MASTER = `${XML}
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
             xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree/></p:cSld>
</p:sldMaster>`;

const SLIDE_MASTER_RELS = `${XML}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;

/** Explicit geometry for the body text box and the picture, in EMU. */
export const BODY_EMU = { x: 914_400, y: 1_828_800, cx: 3_657_600, cy: 914_400 };
export const PICTURE_EMU = { x: 5_486_400, y: 3_657_600, cx: 1_828_800, cy: 1_828_800 };
export const SHAPE_EMU = { x: 914_400, y: 3_657_600, cx: 1_828_800, cy: 1_828_800 };
/** 60000ths of a degree — 90°. */
export const BODY_ROTATION_EMU = 5_400_000;

const SLIDE = `${XML}
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${FIXTURE_BACKGROUND.slice(1)}"/></a:solidFill></p:bgPr></p:bg>
    <p:spTree>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Title 1"/>
          <p:nvPr><p:ph type="title" idx="0"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr/>
        <p:txBody>
          <a:bodyPr/>
          <a:p><a:r><a:rPr lang="en-US" sz="4400" b="1"/><a:t>Inherited title</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Body 2"/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm rot="${BODY_ROTATION_EMU}">
            <a:off x="${BODY_EMU.x}" y="${BODY_EMU.y}"/>
            <a:ext cx="${BODY_EMU.cx}" cy="${BODY_EMU.cy}"/>
          </a:xfrm>
        </p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p>
            <a:pPr algn="ctr"/>
            <a:r>
              <a:rPr lang="en-US" sz="2400" b="1" i="1" u="sng">
                <a:solidFill><a:srgbClr val="C00000"/></a:solidFill>
                <a:latin typeface="Georgia"/>
              </a:rPr>
              <a:t>Styled body</a:t>
            </a:r>
          </a:p>
          <a:p><a:r><a:rPr lang="en-US"/><a:t>Second line</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="4" name="Oval 3"/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm>
            <a:off x="${SHAPE_EMU.x}" y="${SHAPE_EMU.y}"/>
            <a:ext cx="${SHAPE_EMU.cx}" cy="${SHAPE_EMU.cy}"/>
          </a:xfrm>
          <a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>
          <a:solidFill><a:schemeClr val="accent1"/></a:solidFill>
        </p:spPr>
        <p:txBody><a:bodyPr/><a:p/></p:txBody>
      </p:sp>
      <p:pic>
        <p:nvPicPr><p:cNvPr id="5" name="Picture 4"/><p:nvPicPr/><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr>
          <a:xfrm>
            <a:off x="${PICTURE_EMU.x}" y="${PICTURE_EMU.y}"/>
            <a:ext cx="${PICTURE_EMU.cx}" cy="${PICTURE_EMU.cy}"/>
          </a:xfrm>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
</p:sld>`;

const SLIDE_RELS = `${XML}
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`;

/** Build the fixture deck as a `.pptx` ArrayBuffer. */
export async function buildMinimalPptx(): Promise<ArrayBuffer> {
  const zip = new JSZip();

  zip.file('[Content_Types].xml', CONTENT_TYPES);
  zip.file('_rels/.rels', ROOT_RELS);
  zip.file('ppt/presentation.xml', PRESENTATION);
  zip.file('ppt/_rels/presentation.xml.rels', PRESENTATION_RELS);
  zip.file('ppt/theme/theme1.xml', THEME);
  zip.file('ppt/slideMasters/slideMaster1.xml', SLIDE_MASTER);
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', SLIDE_MASTER_RELS);
  zip.file('ppt/slideLayouts/slideLayout1.xml', SLIDE_LAYOUT);
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', SLIDE_LAYOUT_RELS);
  zip.file('ppt/slides/slide1.xml', SLIDE);
  zip.file('ppt/slides/_rels/slide1.xml.rels', SLIDE_RELS);
  zip.file('ppt/media/image1.png', PNG_1X1, { base64: true });

  return zip.generateAsync({ type: 'arraybuffer' });
}

/** EMU → CSS pixels at the fixture's scale. */
export const emuToPx = (emu: number, axis: 'x' | 'y' = 'x'): number =>
  axis === 'x'
    ? (emu * FIXTURE_PX.width) / FIXTURE_EMU.width
    : (emu * FIXTURE_PX.height) / FIXTURE_EMU.height;
