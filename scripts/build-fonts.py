"""Rebuild browser fonts with TeX Live 2026, Python 3 and fontTools 4.69.1."""

from pathlib import Path
from subprocess import check_output

from fontTools import subset
from fontTools.ttLib import TTFont

fonts = Path(__file__).resolve().parents[1] / "src" / "fonts"


def save_face(font, family):
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16, 18):
            record.string = family.encode(record.getEncoding())
    cff = font["CFF "].cff
    cff.fontNames = [family]
    cff[0].FamilyName = cff[0].FullName = family
    font.save(fonts / (family + ".otf"))


# Chromium rejects the CFF hints in NewCM10-Regular 7.1.1. Removing
# the hints preserves the glyph outlines and advances.
source = check_output(["kpsewhich", "NewCM10-Regular.otf"], text=True).strip()
text = TTFont(source, recalcTimestamp=False)
text["CFF "].cff.remove_hints()
save_face(text, "FormaText")

# Chromium doesn't select the 'ssty' alternates under OpenType's math
# script. Give the two optical sizes their own Unicode character maps.
for level, family in enumerate(("FormaScript", "FormaScriptScript")):
    font = TTFont(fonts / "NewCMMath-Regular.otf", recalcTimestamp=False)
    layout = font["GSUB"].table
    feature = next(f.Feature for f in layout.FeatureList.FeatureRecord if f.FeatureTag == "ssty")
    (lookup,) = feature.LookupListIndex
    variants = layout.LookupList.Lookup[lookup].SubTable[0].alternates
    for table in font["cmap"].tables:
        table.cmap = {
            code: variants[name][level]
            for code, name in table.cmap.items()
            if name in variants
        }

    # The full math face still supplies constants, assemblies and all
    # characters for which the font has no optical variants.
    options = subset.Options()
    options.drop_tables += ["GSUB", "GPOS", "GDEF", "MATH", "FFTM", "PfEd"]
    options.name_IDs = ["*"]
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=font.getBestCmap())
    subsetter.subset(font)

    save_face(font, family)
