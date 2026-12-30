"""Rebuild browser fonts with TeX Live 2026, Python 3 and fontTools 4.69.1."""

from pathlib import Path
from shutil import copyfile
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


def save_subset(font, family, codes):
    options = subset.Options()
    options.drop_tables += ["GSUB", "GPOS", "GDEF", "MATH", "FFTM", "PfEd"]
    options.name_IDs = ["*"]
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=codes)
    subsetter.subset(font)
    save_face(font, family)


def source(name):
    return check_output(["kpsewhich", name], text=True).strip()


# Keep the Book faces intact for both MathML and LuaLaTeX. Regular
# supplies only missing characters, e.g. the ballot box and Armenian.
for face, family in (("NewCMMath", "FormaMathFallback"), ("NewCM10", "FormaTextFallback")):
    book = face + "-Book.otf"
    copyfile(source(book), fonts / book)
    regular = TTFont(source(face + "-Regular.otf"), recalcTimestamp=False)
    missing = regular.getBestCmap().keys() - TTFont(fonts / book).getBestCmap().keys()
    save_subset(regular, family, missing)

# Chromium doesn't select the 'ssty' alternates under OpenType's math
# script. Give the two optical sizes their own Unicode character maps.
for level, family in enumerate(("FormaScript", "FormaScriptScript")):
    font = TTFont(fonts / "NewCMMath-Book.otf", recalcTimestamp=False)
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
    save_subset(font, family, font.getBestCmap())
