# -*- coding: utf-8 -*-
"""
Generador de Presentacion Ejecutiva - CarFix Pro (SGIT AutoServicio Total)
Estilo visual: CarFix Pro Dark Industrial (Slate Carbono + Ambar + Cyan + Esmeralda)
15 diapositivas 16:9 con diagramas nativos, KPIs, tablas limpias y notas del expositor.
"""

import os
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

# ---------------------------------------------------------------------------
# Paleta CarFix Pro
# ---------------------------------------------------------------------------
BG_DARK      = RGBColor(0x0B, 0x11, 0x20)  # Slate carbono profundo
BG_CARD      = RGBColor(0x13, 0x1C, 0x2E)  # Tarjeta oscura
BG_CARD_ALT  = RGBColor(0x1B, 0x26, 0x3B)  # Tarjeta resaltada
BORDER_SUB   = RGBColor(0x2B, 0x3A, 0x55)  # Borde sutil

AMBER        = RGBColor(0xF5, 0x9E, 0x0B)  # Acento principal CarFix Pro
ORANGE       = RGBColor(0xF9, 0x73, 0x16)  # Naranja taller
CYAN         = RGBColor(0x38, 0xBD, 0xF8)  # Edge / API / GPS
EMERALD      = RGBColor(0x10, 0xB9, 0x81)  # Exito / 100% / Free Tier
ROSE         = RGBColor(0xF4, 0x3F, 0x5E)  # Seguridad / Honeypot
PURPLE       = RGBColor(0xA8, 0x55, 0xF7)  # SDD / Pruebas / PWA

WHITE        = RGBColor(0xF8, 0xFA, 0xFC)
TEXT_MUTED   = RGBColor(0xCB, 0xD5, 0xE1)
TEXT_DIM     = RGBColor(0x94, 0xA3, 0xB8)

FONT_MAIN    = "Segoe UI"
TOTAL_SLIDES = 15

SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
LOGO_PATH    = os.path.normpath(os.path.join(SCRIPT_DIR, "..", "latex", "unsch-logo.png"))
OUTPUT_PATH  = os.path.join(SCRIPT_DIR, "presentacion-carfixpro.pptx")


# ---------------------------------------------------------------------------
# Helpers de diseno
# ---------------------------------------------------------------------------
def new_presentation():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    return prs


def add_blank_slide(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = BG_DARK
    return slide


def set_notes(slide, text):
    notes_slide = slide.notes_slide
    tf = notes_slide.notes_text_frame
    tf.text = text


def add_rect(slide, left, top, width, height, fill_color, border_color=None, border_pt=1.0, rounded=False):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(shape_type, Inches(left), Inches(top), Inches(width), Inches(height))
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if border_color:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(border_pt)
    else:
        shape.line.fill.background()
    if rounded and hasattr(shape, "adjustments") and len(shape.adjustments) > 0:
        shape.adjustments[0] = 0.08
    return shape


def add_textbox(slide, left, top, width, height, text, font_size=14, bold=False,
                color=WHITE, align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.TOP):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.name = FONT_MAIN
    run.font.size = Pt(font_size)
    run.font.bold = bold
    run.font.color.rgb = color
    return tb


def add_bullets(slide, left, top, width, height, items, font_size=13.5,
                color=TEXT_MUTED, bullet_color=AMBER, space_after=8):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    for idx, item in enumerate(items):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        p.line_spacing = 1.18
        r_b = p.add_run()
        r_b.text = "▸  "
        r_b.font.name = FONT_MAIN
        r_b.font.size = Pt(font_size)
        r_b.font.bold = True
        r_b.font.color.rgb = bullet_color

        if isinstance(item, tuple):
            lead, rest = item
            r1 = p.add_run()
            r1.text = lead + " "
            r1.font.name = FONT_MAIN
            r1.font.size = Pt(font_size)
            r1.font.bold = True
            r1.font.color.rgb = WHITE
            r2 = p.add_run()
            r2.text = rest
            r2.font.name = FONT_MAIN
            r2.font.size = Pt(font_size)
            r2.font.color.rgb = color
        else:
            r1 = p.add_run()
            r1.text = item
            r1.font.name = FONT_MAIN
            r1.font.size = Pt(font_size)
            r1.font.color.rgb = color
    return tb


def add_header_footer(slide, slide_num, section_tag, title, subtitle, accent=AMBER):
    # Barra superior de acento
    add_rect(slide, 0, 0, 13.333, 0.08, accent)
    # Pill de seccion
    pill = add_rect(slide, 0.6, 0.30, 3.1, 0.30, BG_CARD_ALT, border_color=accent, border_pt=1.0, rounded=True)
    add_textbox(slide, 0.70, 0.31, 2.9, 0.28, section_tag, font_size=10.5, bold=True, color=accent, valign=MSO_ANCHOR.MIDDLE)
    # Marca derecha
    add_textbox(slide, 10.2, 0.30, 2.55, 0.30, "CARFIX PRO  ·  IS-488", font_size=10, bold=True, color=TEXT_DIM, align=PP_ALIGN.RIGHT, valign=MSO_ANCHOR.MIDDLE)
    # Titulo y subtitulo
    add_textbox(slide, 0.6, 0.68, 12.1, 0.50, title, font_size=26, bold=True, color=WHITE)
    add_textbox(slide, 0.6, 1.18, 12.1, 0.34, subtitle, font_size=13, color=TEXT_DIM)
    # Linea divisoria sutil
    add_rect(slide, 0.6, 1.56, 12.13, 0.018, BORDER_SUB)
    # Footer
    add_rect(slide, 0.6, 7.06, 12.13, 0.012, BORDER_SUB)
    add_textbox(slide, 0.6, 7.12, 8.5, 0.28, "AutoServicio Total (CarFix Pro)  |  UNSCH – Ingeniería de Sistemas  |  https://carfixpro.dev", font_size=9.5, color=TEXT_DIM)
    add_textbox(slide, 11.2, 7.12, 1.53, 0.28, f"{slide_num:02d} / {TOTAL_SLIDES:02d}", font_size=10, bold=True, color=accent, align=PP_ALIGN.RIGHT)


def add_card(slide, left, top, width, height, title, items=None, accent=AMBER,
             body_text=None, title_size=14.5, body_size=12.5):
    add_rect(slide, left, top, width, height, BG_CARD, border_color=BORDER_SUB, border_pt=1.0, rounded=True)
    # Barra lateral de acento
    add_rect(slide, left, top + 0.14, 0.07, height - 0.28, accent)
    add_textbox(slide, left + 0.20, top + 0.12, width - 0.32, 0.34, title, font_size=title_size, bold=True, color=accent)
    if body_text:
        add_textbox(slide, left + 0.20, top + 0.48, width - 0.32, height - 0.58, body_text, font_size=body_size, color=TEXT_MUTED)
    if items:
        add_bullets(slide, left + 0.20, top + 0.48, width - 0.32, height - 0.56, items, font_size=body_size, bullet_color=accent, space_after=6)


def add_kpi_box(slide, left, top, width, height, value, label, sublabel="", accent=AMBER):
    add_rect(slide, left, top, width, height, BG_CARD_ALT, border_color=accent, border_pt=1.2, rounded=True)
    add_textbox(slide, left + 0.10, top + 0.10, width - 0.20, 0.52, value, font_size=28, bold=True, color=accent, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
    add_textbox(slide, left + 0.10, top + 0.62, width - 0.20, 0.30, label, font_size=12, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    if sublabel:
        add_textbox(slide, left + 0.10, top + 0.90, width - 0.20, 0.28, sublabel, font_size=10, color=TEXT_DIM, align=PP_ALIGN.CENTER)


def add_flow_box(slide, left, top, width, height, title, desc, accent=CYAN):
    add_rect(slide, left, top, width, height, BG_CARD, border_color=accent, border_pt=1.4, rounded=True)
    add_rect(slide, left, top, width, 0.07, accent)
    add_textbox(slide, left + 0.10, top + 0.14, width - 0.20, 0.34, title, font_size=12.5, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_textbox(slide, left + 0.10, top + 0.48, width - 0.20, height - 0.56, desc, font_size=10.5, color=TEXT_MUTED, align=PP_ALIGN.CENTER)


def add_arrow_right(slide, left, top, width=0.32, height=0.26, color=AMBER):
    arr = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(left), Inches(top), Inches(width), Inches(height))
    arr.fill.solid()
    arr.fill.fore_color.rgb = color
    arr.line.fill.background()
    return arr


def add_arrow_down(slide, left, top, width=0.26, height=0.30, color=AMBER):
    arr = slide.shapes.add_shape(MSO_SHAPE.DOWN_ARROW, Inches(left), Inches(top), Inches(width), Inches(height))
    arr.fill.solid()
    arr.fill.fore_color.rgb = color
    arr.line.fill.background()
    return arr


def add_styled_table(slide, left, top, width, height, headers, rows, col_widths=None, accent=AMBER, font_size=11.5):
    num_rows = len(rows) + 1
    num_cols = len(headers)
    table_shape = slide.shapes.add_table(num_rows, num_cols, Inches(left), Inches(top), Inches(width), Inches(height))
    table = table_shape.table
    if col_widths:
        for i, w in enumerate(col_widths):
            table.columns[i].width = Inches(w)

    # Header
    for c_idx, h_text in enumerate(headers):
        cell = table.cell(0, c_idx)
        cell.fill.solid()
        cell.fill.fore_color.rgb = BG_CARD_ALT
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = cell.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.LEFT
        r = p.add_run()
        r.text = h_text
        r.font.name = FONT_MAIN
        r.font.size = Pt(font_size)
        r.font.bold = True
        r.font.color.rgb = accent

    # Rows
    for r_idx, row_data in enumerate(rows):
        row_bg = BG_CARD if r_idx % 2 == 0 else RGBColor(0x0F, 0x17, 0x2A)
        for c_idx, val in enumerate(row_data):
            cell = table.cell(r_idx + 1, c_idx)
            cell.fill.solid()
            cell.fill.fore_color.rgb = row_bg
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = cell.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.LEFT
            r = p.add_run()
            r.text = str(val)
            r.font.name = FONT_MAIN
            r.font.size = Pt(font_size - 0.5)
            r.font.bold = (c_idx == 0)
            r.font.color.rgb = WHITE if c_idx == 0 else TEXT_MUTED
    return table


# ---------------------------------------------------------------------------
# Construccion de las 15 Diapositivas
# ---------------------------------------------------------------------------
def build_deck():
    prs = new_presentation()

    # =======================================================================
    # SLIDE 1: CARATULA OFICIAL UNSCH + IDENTIDAD CARFIX PRO
    # =======================================================================
    s1 = add_blank_slide(prs)
    # Franja izquierda decorativa estilo CarFix Pro
    add_rect(s1, 0, 0, 0.22, 7.5, AMBER)
    add_rect(s1, 0.22, 0, 0.06, 7.5, ORANGE)
    # Panel derecho suave
    add_rect(s1, 8.9, 0, 4.433, 7.5, BG_CARD)
    add_rect(s1, 8.88, 0, 0.03, 7.5, BORDER_SUB)

    # Encabezado institucional UNSCH (izquierda)
    add_textbox(s1, 0.75, 0.55, 7.9, 0.36, "UNIVERSIDAD NACIONAL DE SAN CRISTÓBAL DE HUAMANGA", font_size=14, bold=True, color=AMBER)
    add_textbox(s1, 0.75, 0.90, 7.9, 0.32, "FACULTAD DE INGENIERÍA DE MINAS, GEOLOGÍA Y CIVIL", font_size=11.5, bold=True, color=TEXT_MUTED)
    add_textbox(s1, 0.75, 1.18, 7.9, 0.32, "ESCUELA PROFESIONAL DE INGENIERÍA DE SISTEMAS", font_size=11.5, color=TEXT_DIM)

    add_rect(s1, 0.75, 1.62, 2.4, 0.05, AMBER)

    # Titulo principal
    add_textbox(s1, 0.75, 1.90, 7.9, 0.75, "CARFIX PRO", font_size=46, bold=True, color=WHITE)
    add_textbox(s1, 0.75, 2.70, 7.8, 0.85, "Propuesta de Sistema de Gestión Integral para un Taller Mecánico – “AutoServicio Total”", font_size=20, bold=True, color=CYAN)
    add_textbox(s1, 0.75, 3.62, 7.7, 0.55, "Arquitectura Edge-First, Ciberseguridad Activa (Honeypots), Alta Concurrencia y PWA en Producción 100% Free Tier", font_size=13, color=TEXT_MUTED)

    # Tarjeta de datos academicos
    add_rect(s1, 0.75, 4.42, 7.75, 2.20, BG_CARD, border_color=BORDER_SUB, border_pt=1.0, rounded=True)
    add_rect(s1, 0.75, 4.56, 0.07, 1.92, AMBER)
    meta_lines = [
        ("ASIGNATURA:", "Arquitectura de Software  (Sigla: IS – 488)"),
        ("DOCENTE:", "Ing. ZAPATA CASAVERDE, Richard"),
        ("ALUMNO:", "ATAO HUAMAN, Yordi Ajeo  –  Código: 27222121"),
        ("PRODUCCIÓN:", "https://carfixpro.dev   |   API: https://api.carfixpro.dev"),
    ]
    y_m = 4.56
    for k, v in meta_lines:
        add_textbox(s1, 1.00, y_m, 1.85, 0.36, k, font_size=11.5, bold=True, color=AMBER)
        add_textbox(s1, 2.85, y_m, 5.50, 0.36, v, font_size=12, bold=(k == "ALUMNO:"), color=WHITE if k != "PRODUCCIÓN:" else CYAN)
        y_m += 0.48

    add_textbox(s1, 0.75, 6.82, 7.75, 0.32, "AYACUCHO – PERÚ  ·  2026", font_size=11.5, bold=True, color=TEXT_DIM)

    # Panel derecho: Escudo UNSCH + Badges de impacto
    circ = s1.shapes.add_shape(MSO_SHAPE.OVAL, Inches(9.75), Inches(0.85), Inches(2.75), Inches(2.75))
    circ.fill.solid()
    circ.fill.fore_color.rgb = WHITE
    circ.line.color.rgb = AMBER
    circ.line.width = Pt(3.0)

    if os.path.exists(LOGO_PATH):
        s1.shapes.add_picture(LOGO_PATH, Inches(10.12), Inches(1.06), height=Inches(2.32))

    # Mini KPIs en portada
    add_kpi_box(s1, 9.35, 3.95, 3.55, 0.92, "85 RF · 20 RNF", "Catálogo Completo SDD", "", AMBER)
    add_kpi_box(s1, 9.35, 5.02, 3.55, 0.92, "10,000 VU", "Pruebas de Carga k6", "", CYAN)
    add_kpi_box(s1, 9.35, 6.09, 3.55, 0.92, "$0 / mes", "Producción 100% Free Tier", "", EMERALD)

    set_notes(s1,
        "Buenos días jurado e ingeniero Zapata. Presento CarFix Pro (AutoServicio Total), "
        "un sistema de gestión integral para talleres mecánicos desarrollado bajo Arquitectura de Software IS-488. "
        "Está desplegado en producción real en carfixpro.dev con arquitectura Edge-First, ciberseguridad activa y costo cero."
    )

    # =======================================================================
    # SLIDE 2: PROBLEMATICA Y JUSTIFICACION
    # =======================================================================
    s2 = add_blank_slide(prs)
    add_header_footer(s2, 2, "01 · PROBLEMÁTICA", "El Problema en los Talleres Mecánicos Tradicionales",
                      "Por qué los procesos manuales generan pérdidas operativas, desconfianza del cliente y cuellos de botella.", AMBER)

    add_card(s2, 0.6, 1.82, 3.85, 3.30, "1. Desorden Operativo", [
        ("Órdenes en papel:", "Pérdida de diagnósticos, placas duplicadas e historial fragmentado."),
        ("Sin visibilidad:", "El jefe de taller desconoce qué técnico atiende cada vehículo."),
        ("Cero trazabilidad:", "No existe registro cronológico de las 6 fases del servicio."),
    ], accent=ROSE)

    add_card(s2, 4.74, 1.82, 3.85, 3.30, "2. Fugas de Inventario", [
        ("Stock desfasado:", "Descuentos manuales provocan quiebres de repuestos críticos."),
        ("Sobrevendidos:", "Dos técnicos asignan el mismo repuesto al mismo tiempo."),
        ("Costos ocultos:", "Falta de relación directa entre repuesto usado y orden de trabajo."),
    ], accent=AMBER)

    add_card(s2, 8.88, 1.82, 3.85, 3.30, "3. Brecha con el Cliente", [
        ("Incertidumbre:", "El cliente llama repetidamente para saber si su auto está listo."),
        ("Emergencias lentas:", "Auxilio mecánico sin ubicación GPS precisa en Huamanga."),
        ("Sin notificaciones:", "Ausencia de alertas automáticas en cada avance del taller."),
    ], accent=CYAN)

    # Franja inferior: Solucion propuesta
    add_rect(s2, 0.6, 5.38, 12.13, 1.42, BG_CARD_ALT, border_color=EMERALD, border_pt=1.3, rounded=True)
    add_rect(s2, 0.6, 5.52, 0.08, 1.14, EMERALD)
    add_textbox(s2, 0.85, 5.50, 11.7, 0.34, "SOLUCIÓN: CARFIX PRO — PLATAFORMA WEB + PWA DE ALTA DISPONIBILIDAD", font_size=14, bold=True, color=EMERALD)
    add_textbox(s2, 0.85, 5.88, 11.7, 0.78,
                "Digitaliza el 100% del ciclo del taller: tablero Kanban de 6 fases, inventario con transacciones atómicas, "
                "auxilio mecánico 24/7 con mapa GPS, notificaciones automáticas por correo y seguridad activa con Honeypots, "
                "operando en la red global de Cloudflare sin servidores físicos costosos.",
                font_size=13, color=WHITE)

    set_notes(s2,
        "En un taller tradicional en Ayacucho encontramos tres dolores críticos: órdenes en papel sin trazabilidad, "
        "fugas de inventario por descuentos no atómicos y clientes sin información ni auxilio GPS. "
        "CarFix Pro resuelve los tres pilares en una plataforma Web + PWA moderna."
    )

    # =======================================================================
    # SLIDE 3: OBJETIVOS Y ALCANCE
    # =======================================================================
    s3 = add_blank_slide(prs)
    add_header_footer(s3, 3, "02 · OBJETIVOS Y ALCANCE", "Objetivos de Ingeniería y Cobertura del Sistema",
                      "Metas claras de arquitectura, funcionalidad y calidad verificable en producción.", CYAN)

    # Objetivo General
    add_rect(s3, 0.6, 1.80, 12.13, 1.12, BG_CARD_ALT, border_color=AMBER, border_pt=1.3, rounded=True)
    add_textbox(s3, 0.85, 1.88, 3.0, 0.30, "OBJETIVO GENERAL", font_size=11.5, bold=True, color=AMBER)
    add_textbox(s3, 0.85, 2.20, 11.65, 0.62,
                "Diseñar, implementar y validar en producción un sistema web y PWA de gestión integral para talleres mecánicos "
                "con arquitectura escalable, segura, auditable y de costo cero en infraestructura.",
                font_size=13.5, bold=True, color=WHITE)

    # Objetivos Especificos (Izquierda)
    add_card(s3, 0.6, 3.16, 6.25, 3.68, "Objetivos Específicos", [
        ("Arquitectura Edge + Serverless:", "Responder en milisegundos con Cloudflare Workers y Neon PostgreSQL."),
        ("Desarrollo basado en SDD:", "Especificación OpenAPI 3.1 y contratos TypeScript strict (cero any)."),
        ("Seguridad Activa:", "Validación defensiva + Honeypots de 3 capas con auto-ban distribuido."),
        ("Calidad Demostrada:", "Pruebas unitarias (Vitest), E2E (Playwright) y carga masiva (k6)."),
        ("Automatización CI/CD:", "Despliegue continuo desde GitHub Actions hacia carfixpro.dev."),
    ], accent=CYAN, body_size=12.5)

    # Alcance por Modulos (Derecha)
    add_card(s3, 7.12, 3.16, 5.61, 3.68, "Alcance Funcional (Web + PWA)", [
        ("Landing Pública:", "Catálogo de servicios, mapa Huamanga, cookies y avisos legales."),
        ("Órdenes Kanban:", "6 fases con correos automáticos en cada cambio de estado."),
        ("Inventario Atómico:", "Control de stock mínimo y descuentos libres de colisiones."),
        ("Auxilio 24/7 GPS:", "Geolocalización en vivo con Leaflet y despacho de grúa."),
        ("KPIs & Radar Honeypot:", "Métricas de negocio y control de atacantes (solo ADMIN)."),
    ], accent=EMERALD, body_size=12.5)

    set_notes(s3,
        "Nuestro objetivo no fue solo programar un CRUD, sino construir una arquitectura de producción completa: "
        "Edge-First, contratos SDD, seguridad activa y pruebas de estrés reales, cubriendo cinco módulos clave tanto en Web como en PWA."
    )

    # =======================================================================
    # SLIDE 4: STAKEHOLDERS Y REQUISITOS
    # =======================================================================
    s4 = add_blank_slide(prs)
    add_header_footer(s4, 4, "03 · STAKEHOLDERS Y REQUISITOS", "Actores del Sistema y Catálogo de 105 Requisitos",
                      "Roles con control de acceso RBAC estricto y trazabilidad completa de requisitos funcionales y no funcionales.", AMBER)

    # Tabla de Stakeholders (Izquierda)
    add_styled_table(
        s4, 0.6, 1.82, 7.65, 3.45,
        headers=["Rol / Actor", "Perfil RBAC", "Responsabilidad Principal"],
        rows=[
            ["Administrador (PIGI)", "ADMIN", "KPIs globales, gestión de Staff y Radar Honeypot."],
            ["Jefe de Taller", "MECHANIC / STAFF", "Asignación Kanban (6 fases) y control de repuestos."],
            ["Técnico Mecánico", "MECHANIC", "Diagnóstico, reparación y actualización de órdenes."],
            ["Cliente / Propietario", "CLIENT", "Registro defensivo, seguimiento en vivo y Auxilio 24/7."],
            ["Visitante Público", "PUBLIC", "Landing, ubicación en mapa y solicitud de auxilio."],
        ],
        col_widths=[2.15, 1.65, 3.85],
        accent=AMBER, font_size=11.5
    )

    # KPIs de Requisitos (Derecha)
    add_kpi_box(s4, 8.55, 1.82, 2.00, 1.32, "85", "Requisitos", "Funcionales (RF)", AMBER)
    add_kpi_box(s4, 10.73, 1.82, 2.00, 1.32, "20", "Requisitos", "No Funcionales (RNF)", CYAN)

    add_card(s4, 8.55, 3.32, 4.18, 3.50, "Distribución del Catálogo", [
        ("RF-01 a RF-18:", "Auth, RBAC y validación defensiva."),
        ("RF-19 a RF-42:", "Órdenes Kanban (6 fases) y clientes."),
        ("RF-43 a RF-60:", "Inventario atómico y alertas."),
        ("RF-61 a RF-74:", "Auxilio 24/7 GPS y notificaciones."),
        ("RF-75 a RF-85:", "KPIs, Honeypots y cumplimiento legal."),
        ("RNF-01 a RNF-20:", "Latencia, seguridad, PWA y Free Tier."),
    ], accent=EMERALD, body_size=11.5)

    # Nota inferior izquierda
    add_card(s4, 0.6, 5.46, 7.65, 1.36, "Trazabilidad e Ingeniería de Requisitos",
             body_text="Cada requisito RF y RNF está vinculado a su endpoint OpenAPI, su tabla en PostgreSQL, "
                       "su prueba automatizada (Vitest / Playwright / k6) y su control de autorización JWT + RBAC.",
             accent=CYAN, body_size=12)

    set_notes(s4,
        "Definimos 5 actores con aislamiento de permisos RBAC. El catálogo comprende 85 requisitos funcionales "
        "y 20 no funcionales, cada uno trazable hacia su contrato OpenAPI y sus pruebas automatizadas."
    )

    # =======================================================================
    # SLIDE 5: ENFOQUE SDD Y MONOREPO
    # =======================================================================
    s5 = add_blank_slide(prs)
    add_header_footer(s5, 5, "04 · METODOLOGÍA SDD", "Desarrollo Basado en Especificaciones (SDD) y Monorepo",
                      "Primero se define el contrato OpenAPI y los esquemas compartidos; luego se implementa con cero ambigüedad.", PURPLE)

    # Flujo SDD horizontal
    steps_sdd = [
        ("1. Contrato OpenAPI", "specs/openapi.yaml\ndefine rutas, payloads\ny códigos HTTP.", PURPLE),
        ("2. Tipos Compartidos", "packages/shared\nZod + TypeScript strict\n(cero uso de any).", CYAN),
        ("3. Backend API", "apps/api (Hono)\nValida contra Zod y\nejecuta reglas de negocio.", AMBER),
        ("4. Frontend + PWA", "apps/web (React/Vite)\nConsume tipos exactos\nsin desincronización.", EMERALD),
    ]
    x_f = 0.6
    for i, (t, d, c) in enumerate(steps_sdd):
        add_flow_box(s5, x_f, 1.85, 2.75, 1.65, t, d, accent=c)
        if i < 3:
            add_arrow_right(s5, x_f + 2.83, 2.54, 0.24, 0.24, AMBER)
        x_f += 3.13

    # Estructura del Monorepo (Izquierda)
    add_card(s5, 0.6, 3.82, 6.0, 3.00, "Estructura del Monorepo (GitHub)", [
        ("apps/web:", "React 19, Vite, TailwindCSS, Leaflet y Service Worker PWA."),
        ("apps/api:", "Hono en Cloudflare Workers, Drizzle ORM y Resend."),
        ("packages/shared:", "Esquemas Zod, tipos TypeScript y reglas de validación."),
        ("specs/ y tests/:", "OpenAPI 3.1, pruebas Vitest, Playwright y scripts k6."),
        ("docs/:", "Documentación LaTeX (55 págs.) y arquitectura oficial."),
    ], accent=PURPLE, body_size=12.2)

    # Stack Tecnológico (Derecha)
    add_card(s5, 6.85, 3.82, 5.88, 3.00, "¿Por qué este Stack Tecnológico?", [
        ("TypeScript Strict:", "Detecta errores en compilación antes de llegar a producción."),
        ("Hono + Workers:", "Arranque en frío < 5 ms, ideal para picos de concurrencia."),
        ("Drizzle ORM:", "SQL tipado y ligero, sin sobrecarga de memoria en Edge."),
        ("Zod Único:", "Misma validación en navegador (UX) y servidor (seguridad)."),
        ("100% Open Source:", "Cero vendor lock-in y mantenimiento sostenible."),
    ], accent=AMBER, body_size=12.2)

    set_notes(s5,
        "Trabajamos bajo SDD (Specification-Driven Development). Un solo repositorio agrupa la especificación OpenAPI, "
        "los esquemas Zod compartidos, la API en Hono y el frontend React PWA. Así eliminamos errores de integración."
    )

    # =======================================================================
    # SLIDE 6: ARQUITECTURA DE ALTO NIVEL
    # =======================================================================
    s6 = add_blank_slide(prs)
    add_header_footer(s6, 6, "05 · ARQUITECTURA ALTO NIVEL", "Arquitectura Edge-First y Servicios Cloud Desacoplados",
                      "Todo el tráfico entra por la red global Anycast de Cloudflare, protegiendo origen, base de datos y colas.", CYAN)

    # Capa 1: Clientes
    add_flow_box(s6, 0.6, 1.95, 2.25, 1.45, "Clientes Web & PWA", "Navegador Desktop\nAndroid / iOS PWA\nhttps://carfixpro.dev", WHITE)
    add_arrow_right(s6, 2.93, 2.55, 0.24, 0.24, CYAN)

    # Capa 2: Cloudflare Edge
    add_flow_box(s6, 3.25, 1.95, 2.65, 1.45, "Cloudflare Edge + CDN", "DNS Anycast + SSL/TLS\nBalanceo Global L7\nWAF + Assets Estáticos", AMBER)
    add_arrow_right(s6, 5.98, 2.55, 0.24, 0.24, CYAN)

    # Capa 3: API Worker
    add_flow_box(s6, 6.30, 1.95, 2.75, 1.45, "API Serverless (Hono)", "api.carfixpro.dev\nJWT + RBAC + Honeypots\nAsyncLocalStorage Scope", CYAN)
    add_arrow_right(s6, 9.13, 2.55, 0.24, 0.24, CYAN)

    # Capa 4: Datos y Servicios (3 cajas apiladas a la derecha)
    add_flow_box(s6, 9.45, 1.75, 3.28, 1.05, "Neon PostgreSQL (Serverless)", "Pool HTTP/WebSocket · Transacciones\nACID · Persistencia Principal", EMERALD)
    add_flow_box(s6, 9.45, 2.95, 3.28, 1.05, "Upstash Redis (Edge KV)", "Caché L2 · Rate Limit 429\nAuto-Ban Honeypot · Cola + DLQ", ROSE)
    add_flow_box(s6, 9.45, 4.15, 3.28, 1.05, "Resend API + Cron Trigger", "Correos transaccionales (6 fases)\nReintento automático cada 5 min", PURPLE)

    # Panel explicativo inferior izquierdo
    add_card(s6, 0.6, 3.72, 8.45, 3.08, "Beneficios Arquitectónicos Clave", [
        ("Balanceo de Carga Global (Sin servidor único):", "Cloudflare Anycast enruta al usuario al nodo más cercano (Lima/Bogotá/Miami) con failover automático."),
        ("Aislamiento de Cómputo (V8 Isolates):", "Escala horizontalmente de 0 a miles de peticiones sin contenedores ociosos."),
        ("Resolución de Cuello de Botella CF-1102:", "Router cacheado por isolate con AsyncLocalStorage eliminó el consumo excesivo de CPU."),
        ("Desacoplamiento de Correos:", "Si el proveedor SMTP falla, el evento se encola en Redis y un Cron Trigger lo reintenta sin bloquear al usuario."),
    ], accent=CYAN, body_size=12)

    # Caja inferior derecha: Costo
    add_kpi_box(s6, 9.45, 5.40, 3.28, 1.40, "300+ PoPs", "Red Edge Global", "Costo de infraestructura: $0/mes", EMERALD)

    set_notes(s6,
        "Esta es nuestra arquitectura de alto nivel. El usuario accede a carfixpro.dev vía Cloudflare Edge, "
        "que sirve el frontend estático y balancea el tráfico hacia la API Hono en Workers. "
        "Atrás operan Neon PostgreSQL para persistencia ACID, Upstash Redis para caché, rate-limit y colas, y Resend para correos."
    )

    # =======================================================================
    # SLIDE 7: ARQUITECTURA DE BAJO NIVEL Y BASE DE DATOS
    # =======================================================================
    s7 = add_blank_slide(prs)
    add_header_footer(s7, 7, "06 · BAJO NIVEL Y DATOS", "Modelo Relacional y Flujo Interno de Negocio",
                      "Diseño normalizado en PostgreSQL con transacciones atómicas y máquina de estados de 6 fases.", EMERALD)

    # Entidades principales (Izquierda)
    add_styled_table(
        s7, 0.6, 1.82, 6.25, 3.30,
        headers=["Tabla PostgreSQL", "Propósito / Integridad"],
        rows=[
            ["users", "DNI (8 dig), teléfono (9 dig), hash PBKDF2 y rol RBAC."],
            ["vehicles", "Placas únicas normalizadas ligadas al cliente."],
            ["work_orders", "Órdenes de servicio con estado Kanban (6 fases)."],
            ["inventory_items", "Repuestos con stock actual, mínimo y precio unitario."],
            ["order_parts", "Relación orden-repuesto con descuento atómico SQL."],
            ["roadside_requests", "Solicitudes de auxilio 24/7 con latitud/longitud GPS."],
        ],
        col_widths=[2.05, 4.20],
        accent=EMERALD, font_size=11.5
    )

    # Transaccion Atomica (Derecha arriba)
    add_card(s7, 7.10, 1.82, 5.63, 2.30, "Integridad en Inventario (Transacción Atómica)", [
        ("Prevención de Race Conditions:", "UPDATE inventory_items SET stock = stock - qty WHERE id = $1 AND stock >= qty."),
        ("Cero stock negativo:", "Si dos mecánicos solicitan la última unidad a la vez, solo uno gana y el segundo recibe HTTP 409."),
    ], accent=AMBER, body_size=12)

    # Request Scope (Derecha abajo)
    add_card(s7, 7.10, 4.30, 5.63, 2.50, "Patrón AsyncLocalStorage en Workers", [
        ("Problema resuelto:", "Crear una app Hono por request agotaba CPU bajo 600 escrituras concurrentes (CF-1102)."),
        ("Solución limpia:", "Un solo router precompilado por isolate + contexto por petición en AsyncLocalStorage."),
        ("Resultado:", "100% de escrituras exitosas y latencia estable."),
    ], accent=CYAN, body_size=12)

    # Maquina de estados Kanban (Inferior izquierda)
    add_textbox(s7, 0.6, 5.26, 6.25, 0.30, "MÁQUINA DE ESTADOS — KANBAN DE 6 FASES (NOTIFICACIÓN EN CADA CAMBIO)", font_size=10.5, bold=True, color=AMBER)
    fases = ["1. Recepción", "2. Diagnóstico", "3. Cotización", "4. Reparación", "5. Control", "6. Listo"]
    x_k = 0.6
    for idx, f_name in enumerate(fases):
        c_f = EMERALD if idx == 5 else (AMBER if idx in (0, 3) else CYAN)
        add_rect(s7, x_k, 5.64, 0.96, 0.85, BG_CARD_ALT, border_color=c_f, border_pt=1.2, rounded=True)
        add_textbox(s7, x_k + 0.03, 5.72, 0.90, 0.68, f_name, font_size=9.5, bold=True, color=WHITE, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        if idx < 5:
            add_textbox(s7, x_k + 0.96, 5.88, 0.10, 0.30, "›", font_size=14, bold=True, color=AMBER, align=PP_ALIGN.CENTER)
        x_k += 1.06

    set_notes(s7,
        "A nivel interno, PostgreSQL garantiza consistencia ACID. Destacan dos decisiones técnicas: "
        "el descuento atómico de inventario para evitar stock negativo bajo concurrencia, y el patrón AsyncLocalStorage "
        "que eliminó el error de CPU CF-1102 en Cloudflare Workers."
    )

    # =======================================================================
    # SLIDE 8: ESCALABILIDAD, CACHE Y COLAS
    # =======================================================================
    s8 = add_blank_slide(prs)
    add_header_footer(s8, 8, "07 · ESCALABILIDAD Y RESILIENCIA", "Caché Multinivel, Rate Limiting y Colas con DLQ",
                      "Estrategia diseñada para absorber picos de tráfico sin saturar la base de datos y manteniéndose en Plan Free.", AMBER)

    # 3 Capas de Cache
    add_card(s8, 0.6, 1.82, 3.85, 2.38, "Caché L1 (Memoria Isolate)", [
        ("Dónde:", "Dentro del propio Cloudflare Worker."),
        ("Latencia:", "< 1 ms (lectura en RAM local)."),
        ("Uso:", "Catálogos públicos, health y metadatos calientes."),
    ], accent=EMERALD, body_size=12)

    add_card(s8, 4.74, 1.82, 3.85, 2.38, "Caché L2 (Upstash Redis)", [
        ("Dónde:", "Redis distribuido compartido entre nodos."),
        ("Latencia:", "5 – 15 ms global."),
        ("Uso:", "KPIs, listas frecuentes, Rate Limit y lista de IPs baneadas."),
    ], accent=CYAN, body_size=12)

    add_card(s8, 8.88, 1.82, 3.85, 2.38, "Caché Edge (Cloudflare CDN)", [
        ("Dónde:", "300+ nodos perimetrales HTTP."),
        ("Latencia:", "10 – 30 ms directo al usuario."),
        ("Uso:", "Bundles JS/CSS, iconos PWA y endpoints públicos cacheables."),
    ], accent=AMBER, body_size=12)

    # Rate Limiting + Colas (Inferior)
    add_card(s8, 0.6, 4.42, 5.90, 2.40, "Rate Limiting Distribuido (HTTP 429)", [
        ("Ventana deslizante en Redis:", "Limita abusos por IP en Login, Registro y Auxilio 24/7."),
        ("Protección de cuota Free:", "Evita que un bot agote Neon o Resend."),
        ("Bypass controlado:", "Cabecera X-Load-Test-Key para pruebas k6 autorizadas."),
    ], accent=ROSE, body_size=12)

    add_card(s8, 6.83, 4.42, 5.90, 2.40, "Encolamiento Persistente + DLQ + Cron Gratis", [
        ("Cola de reintentos:", "Correos fallidos se guardan en Upstash Redis."),
        ("Cron Trigger (*/5 * * * *):", "Worker gratuito procesa reintentos cada 5 minutos."),
        ("Dead Letter Queue (DLQ):", "Tras agotar intentos, pasa a DLQ para auditoría sin pérdida."),
    ], accent=PURPLE, body_size=12)

    set_notes(s8,
        "Para soportar miles de usuarios sin pagar servidores, implementamos caché en tres niveles: "
        "L1 en memoria del Worker, L2 en Upstash Redis y Edge CDN en Cloudflare. "
        "Sumamos Rate Limiting distribuido y una cola persistente con Dead Letter Queue procesada por un Cron gratuito."
    )

    # =======================================================================
    # SLIDE 9: CIBERSEGURIDAD ACTIVA (HONEYPOTS 3 CAPAS)
    # =======================================================================
    s9 = add_blank_slide(prs)
    add_header_footer(s9, 9, "08 · CIBERSEGURIDAD ACTIVA", "Defensa en Profundidad: Honeypots de 3 Capas + UX Defensiva",
                      "No solo bloqueamos ataques: detectamos bots, atrapamos escáneres y damos visibilidad al administrador.", ROSE)

    add_card(s9, 0.6, 1.82, 3.85, 3.15, "Capa 1 · Trampas en Formularios", [
        ("Campos invisibles anti-bot:", "Presentes en Registro, Login y Auxilio 24/7."),
        ("Invisibles al humano:", "Ocultos fuera del flujo visual y de teclado."),
        ("Acción:", "Si un bot los rellena, se rechaza y registra el evento."),
    ], accent=AMBER, body_size=12)

    add_card(s9, 4.74, 1.82, 3.85, 3.15, "Capa 2 · Rutas Señuelo + Auto-Ban", [
        ("Endpoints trampa:", "/.env, /.git/config, /wp-admin, /phpmyadmin, /api/v1/debug/secrets."),
        ("Respuesta instantánea:", "Registro estructurado de IP, ruta y User-Agent."),
        ("Auto-Ban en Redis:", "Bloqueo temporal automático en el perímetro."),
    ], accent=ROSE, body_size=12)

    add_card(s9, 8.88, 1.82, 3.85, 3.15, "Capa 3 · Canarios & Radar ADMIN", [
        ("Credenciales canario:", "Detectan intentos de intrusión o reutilización."),
        ("Radar Honeypot:", "Panel exclusivo del rol ADMIN en KPIs & Staff."),
        ("Control total:", "Lista de IPs bloqueadas con botón de desbloqueo en 1 clic."),
    ], accent=CYAN, body_size=12)

    # Validacion defensiva inferior
    add_rect(s9, 0.6, 5.20, 12.13, 1.60, BG_CARD_ALT, border_color=EMERALD, border_pt=1.2, rounded=True)
    add_rect(s9, 0.6, 5.34, 0.08, 1.32, EMERALD)
    add_textbox(s9, 0.85, 5.32, 11.6, 0.34, "VALIDACIÓN DEFENSIVA Y CUMPLIMIENTO LEGAL (LEY N° 29733 — PERÚ)", font_size=13.5, bold=True, color=EMERALD)
    add_textbox(s9, 0.85, 5.70, 11.6, 0.96,
                "• DNI restringido estrictamente a 8 dígitos numéricos   • Celular peruano de 9 dígitos iniciando en 9   "
                "• Contraseña robusta con confirmación y sugerencias progresivas al interactuar   "
                "• JWT firmado, contraseñas con hash seguro, banner de Cookies, Política de Privacidad y Términos y Condiciones.",
                font_size=12.2, color=WHITE)

    set_notes(s9,
        "Un diferencial fuerte del proyecto es la seguridad activa. Implementamos Honeypots en tres capas: "
        "campos trampa invisibles en formularios, rutas señuelo como /.env o /wp-admin que banean automáticamente en Redis, "
        "y un Radar Honeypot visible solo para el administrador. Todo complementado con validación defensiva."
    )

    # =======================================================================
    # SLIDE 10: DOMINIO, DNS, CDN Y CI/CD
    # =======================================================================
    s10 = add_blank_slide(prs)
    add_header_footer(s10, 10, "09 · DEVOPS Y CI/CD", "Dominio Propio, DNS/CDN y Despliegue Continuo Automatizado",
                      "Infraestructura real con dominio carfixpro.dev gestionado en Cloudflare y pipeline en GitHub Actions.", CYAN)

    # Pipeline CI/CD horizontal
    pipe = [
        ("Git Push (main)", "Commit verificado\nen GitHub\nsoftware_taller", WHITE),
        ("CI: Lint & Types", "TypeScript strict\nValidación Zod\nCero errores", PURPLE),
        ("CI: Vitest", "Pruebas unitarias\ne integración\nautomatizadas", AMBER),
        ("CD: Edge Deploy", "Wrangler despliega\nAPI + Web Assets\na Cloudflare", CYAN),
        ("Producción Live", "carfixpro.dev\napi.carfixpro.dev\nHTTPS TLS 1.3", EMERALD),
    ]
    x_p = 0.6
    for i, (t, d, c) in enumerate(pipe):
        add_flow_box(s10, x_p, 1.85, 2.15, 1.55, t, d, accent=c)
        if i < 4:
            add_arrow_right(s10, x_p + 2.21, 2.50, 0.22, 0.22, AMBER)
        x_p += 2.49

    # Tabla DNS y Dominios (Izquierda)
    add_styled_table(
        s10, 0.6, 3.72, 6.40, 3.05,
        headers=["Dominio / Subdominio", "Servicio", "Protección"],
        rows=[
            ["carfixpro.dev", "Frontend React + PWA", "Cloudflare Proxy + SSL"],
            ["www.carfixpro.dev", "Alias Web Principal", "Cloudflare Proxy + SSL"],
            ["api.carfixpro.dev", "API Hono (Workers)", "TLS 1.3 + CORS Estricto"],
            ["api.carfixpro.dev/docs", "Documentación OpenAPI", "Contrato SDD en vivo"],
        ],
        col_widths=[2.35, 2.05, 2.00],
        accent=CYAN, font_size=11.5
    )

    # Configuracion y Seguridad DevOps (Derecha)
    add_card(s10, 7.25, 3.72, 5.48, 3.05, "Buenas Prácticas DevOps Aplicadas", [
        ("Dominio real en Name.com:", "Delegación de Nameservers hacia Cloudflare DNS."),
        ("Secretos seguros:", "Variables inyectadas vía GitHub Secrets y Wrangler Secrets (cero claves en el repo)."),
        ("CORS Multi-Origen:", "Permite únicamente carfixpro.dev, www.carfixpro.dev y entorno local."),
        ("Cero Downtime:", "Despliegues atómicos en segundos en toda la red global."),
    ], accent=EMERALD, body_size=12)

    set_notes(s10,
        "Adquirimos el dominio real carfixpro.dev y delegamos su DNS a Cloudflare. "
        "Cada push a main dispara GitHub Actions: valida tipos, ejecuta Vitest y despliega automáticamente "
        "tanto la Web como la API sin tiempo de inactividad."
    )

    # =======================================================================
    # SLIDE 11: ESTRATEGIA DE PRUEBAS (VITEST + PLAYWRIGHT)
    # =======================================================================
    s11 = add_blank_slide(prs)
    add_header_footer(s11, 11, "10 · CALIDAD Y TESTING", "Pruebas Unitarias, Integración y Auditoría E2E con Playwright",
                      "Validación automatizada de lógica de negocio, contratos HTTP y experiencia real en navegador.", PURPLE)

    add_card(s11, 0.6, 1.82, 5.90, 3.30, "Pruebas Unitarias e Integración (Vitest)", [
        ("Validación de esquemas:", "DNI 8 dígitos, celular 9 dígitos, placas y contraseñas."),
        ("Seguridad Honeypot:", "Verificación de campos trampa, rutas señuelo y auto-ban."),
        ("Reglas de negocio:", "Transiciones de 6 fases Kanban y descuentos atómicos."),
        ("Contratos API:", "Respuestas 200/201/400/401/403/409/429 verificadas en CI."),
    ], accent=PURPLE, body_size=12.5)

    add_card(s11, 6.83, 1.82, 5.90, 3.30, "Auditoría End-to-End (Playwright Real)", [
        ("Navegación completa:", "Clics reales en Landing, Modales, Login, Registro y Mapa."),
        ("5 Hallazgos corregidos:", "Se detectaron y repararon 5 detalles de UI/UX antes de cerrar."),
        ("Registro sin scroll:", "Modal optimizado para verse completo en una sola pantalla."),
        ("Sugerencias progresivas:", "Requisitos de contraseña aparecen solo al interactuar."),
    ], accent=CYAN, body_size=12.5)

    # Barra de resultados
    add_kpi_box(s11, 0.6, 5.40, 2.85, 1.40, "100%", "Tests Vitest", "Integrados en GitHub Actions", EMERALD)
    add_kpi_box(s11, 3.70, 5.40, 2.85, 1.40, "5 / 5", "Hallazgos E2E", "Corregidos vía Playwright", CYAN)
    add_kpi_box(s11, 6.80, 5.40, 2.85, 1.40, "0 any", "TypeScript Strict", "Tipado extremo en monorepo", PURPLE)
    add_kpi_box(s11, 9.90, 5.40, 2.83, 1.40, "Real", "Correos Verificados", "Entrega real en las 6 fases", AMBER)

    set_notes(s11,
        "No dejamos la calidad al azar. Ejecutamos pruebas unitarias y de integración con Vitest en cada commit, "
        "y auditamos la interfaz real con Playwright, detectando y corrigiendo 5 mejoras de UX como el modal de registro sin scroll."
    )

    # =======================================================================
    # SLIDE 12: PRUEBAS DE CARGA Y ESTRES (k6 + 600 ESCRITURAS REALES)
    # =======================================================================
    s12 = add_blank_slide(prs)
    add_header_footer(s12, 12, "11 · PRUEBAS DE CARGA", "Rendimiento Comprobado: k6 (2k–10k VU) y Concurrencia Real",
                      "Simulaciones de alto tráfico en Edge y prueba real de 100 clientes × 6 fases simultáneas en producción.", AMBER)

    # Tabla de Perfiles k6
    add_styled_table(
        s12, 0.6, 1.82, 12.13, 2.75,
        headers=["Escenario de Prueba", "Carga / Concurrencia", "Objetivo Técnico", "Resultado Verificado"],
        rows=[
            ["k6 Perfil 1 (Carga Alta)", "2,000 VU concurrentes", "Validar respuesta Edge + Caché L1/L2", "Aprobado · Latencia en milisegundos"],
            ["k6 Perfil 2 (Pico Masivo)", "5,000 VU concurrentes", "Verificar absorción CDN + Rate Limit", "Aprobado · Cero caídas de servicio"],
            ["k6 Perfil 3 (Estrés Extremo)", "10,000 VU concurrentes", "Comprobar degradación controlada", "Aprobado · Sistema estable y recuperable"],
            ["Prueba Real E2E (6 Fases)", "100 clientes × 6 fases = 600 escrituras", "BD Neon + Correos Resend en vivo", "600 / 600 exitosas (100% · Cero CF-1102)"],
        ],
        col_widths=[2.75, 2.85, 3.25, 3.28],
        accent=AMBER, font_size=11.5
    )

    # KPIs de Impacto
    add_kpi_box(s12, 0.6, 4.82, 2.85, 1.92, "10,000", "Usuarios Virtuales", "Máximo probado en k6", AMBER)
    add_kpi_box(s12, 3.70, 4.82, 2.85, 1.92, "600 / 600", "Escrituras Reales", "100 clientes × 6 fases (100%)", EMERALD)
    add_kpi_box(s12, 6.80, 4.82, 2.85, 1.92, "0", "Errores CF-1102", "Eliminados con AsyncLocalStorage", CYAN)
    add_kpi_box(s12, 9.90, 4.82, 2.83, 1.92, "Live", "Observabilidad", "Métricas en Cloudflare Workers", PURPLE)

    set_notes(s12,
        "Ejecutamos pruebas de carga con k6 para 2,000, 5,000 y 10,000 usuarios virtuales, y además realizamos "
        "una prueba real en producción creando 100 clientes con placas únicas y haciéndolos avanzar por las 6 fases: "
        "600 de 600 escrituras exitosas al 100% tras optimizar el aislamiento con AsyncLocalStorage."
    )

    # =======================================================================
    # SLIDE 13: FLUJO FUNCIONAL DEL SISTEMA (WEB)
    # =======================================================================
    s13 = add_blank_slide(prs)
    add_header_footer(s13, 13, "12 · DEMOSTRACIÓN WEB", "Recorrido Funcional por Módulos en carfixpro.dev",
                      "Experiencia intuitiva orientada al negocio, desde la captación del cliente hasta la entrega del vehículo.", CYAN)

    modulos = [
        ("1. Landing Comercial", "Hero profesional, métricas de negocio, mapa interactivo en Huamanga, banner de cookies y modales legales.", AMBER),
        ("2. Registro & Login Defensivo", "DNI exacto de 8 dígitos, celular peruano de 9 dígitos (inicia en 9), contraseña fuerte + confirmación sin scroll.", CYAN),
        ("3. Tablero Kanban (6 Fases)", "Gestión visual de órdenes desde Recepción hasta Listo; cada avance envía correo automático al cliente.", EMERALD),
        ("4. Inventario & KPIs ADMIN", "Control de repuestos con alertas de stock mínimo, panel de rendimiento del taller y Radar Honeypot exclusivo.", PURPLE),
    ]
    positions = [(0.6, 1.82), (6.80, 1.82), (0.6, 4.42), (6.80, 4.42)]
    for (title, desc, col), (lx, ty) in zip(modulos, positions):
        add_rect(s13, lx, ty, 5.93, 2.35, BG_CARD, border_color=BORDER_SUB, border_pt=1.0, rounded=True)
        add_rect(s13, lx, ty, 5.93, 0.08, col)
        add_textbox(s13, lx + 0.22, ty + 0.22, 5.5, 0.38, title, font_size=16, bold=True, color=col)
        add_textbox(s13, lx + 0.22, ty + 0.72, 5.5, 1.45, desc, font_size=13, color=TEXT_MUTED)

    set_notes(s13,
        "En la demostración web el flujo es directo: el cliente llega a la landing en carfixpro.dev, "
        "se registra con validaciones defensivas peruanas, su vehículo entra al tablero Kanban de 6 fases "
        "y el administrador controla inventario, KPIs y el Radar Honeypot en tiempo real."
    )

    # =======================================================================
    # SLIDE 14: AUXILIO MECANICO 24/7 Y APLICATIVO PWA
    # =======================================================================
    s14 = add_blank_slide(prs)
    add_header_footer(s14, 14, "13 · AUXILIO 24/7 Y PWA", "Geolocalización GPS en Huamanga y Experiencia Móvil PWA",
                      "Atención de emergencias en ruta y aplicación instalable en Android/iOS sin tiendas de terceros.", EMERALD)

    # Izquierda: Auxilio 24/7
    add_card(s14, 0.6, 1.82, 5.90, 4.98, "Módulo de Auxilio Mecánico 24/7 (GPS)", [
        ("Ubicación en 1 clic:", "Captura coordenadas GPS del conductor y las muestra en mapa oscuro Leaflet."),
        ("Cobertura Huamanga:", "Referencia directa del taller en Ayacucho para despacho rápido de grúa."),
        ("Solicitud segura:", "Protegida con Rate Limiting y trampa Honeypot anti-bot."),
        ("Confirmación por correo:", "El cliente recibe aviso inmediato con el número de ticket de auxilio."),
        ("Seguimiento centralizado:", "El taller visualiza emergencias entrantes y asigna técnico al instante."),
    ], accent=ORANGE, body_size=12.5)

    # Derecha: PWA Movil
    add_card(s14, 6.83, 1.82, 5.90, 4.98, "Aplicativo Móvil PWA (Android / iOS)", [
        ("Instalable desde el navegador:", "Botón “Añadir a pantalla de inicio” con manifest.webmanifest."),
        ("Caché Offline inteligente:", "Service Worker almacena la interfaz para carga instantánea en campo."),
        ("Diseño 100% responsivo:", "Pensado para mecánicos con celular en el foso y clientes en carretera."),
        ("Cero comisiones ni tiendas:", "Actualización inmediata al desplegar en Cloudflare Edge."),
        ("Misma seguridad:", "Sesión JWT, HTTPS obligatorio y validación defensiva integrada."),
    ], accent=EMERALD, body_size=12.5)

    set_notes(s14,
        "Para emergencias en ruta, el módulo de Auxilio 24/7 captura la ubicación GPS en mapa Leaflet "
        "y envía confirmación por correo. Además, al ser una PWA instalable, funciona como app nativa en Android e iOS "
        "sin costos de Play Store ni App Store."
    )

    # =======================================================================
    # SLIDE 15: CONCLUSIONES Y LOGROS
    # =======================================================================
    s15 = add_blank_slide(prs)
    add_header_footer(s15, 15, "14 · CONCLUSIONES", "Conclusiones, Cumplimiento de Criterios y Cierre",
                      "CarFix Pro demuestra que es posible construir software de nivel empresarial con arquitectura moderna y $0/mes.", AMBER)

    # 4 KPIs finales
    add_kpi_box(s15, 0.6, 1.82, 2.85, 1.38, "14 / 14", "Criterios Cumplidos", "Arquitectura, SDD, CI/CD, k6", EMERALD)
    add_kpi_box(s15, 3.70, 1.82, 2.85, 1.38, "105", "Requisitos", "85 RF + 20 RNF trazables", AMBER)
    add_kpi_box(s15, 6.80, 1.82, 2.85, 1.38, "3 Capas", "Honeypots Activos", "Auto-Ban + Radar ADMIN", ROSE)
    add_kpi_box(s15, 9.90, 1.82, 2.83, 1.38, "$0 / mes", "100% Free Tier", "En producción carfixpro.dev", CYAN)

    # Conclusiones principales
    add_card(s15, 0.6, 3.45, 7.70, 3.35, "Conclusiones Clave del Proyecto", [
        ("Arquitectura validada en producción:", "Edge Computing + Serverless ofrece baja latencia y escalamiento horizontal real sin servidores dedicados."),
        ("Ingeniería rigurosa:", "SDD + TypeScript strict + Vitest + Playwright garantizaron calidad y mantenimiento limpio."),
        ("Resiliencia comprobada:", "Caché L1/L2/Edge, colas con DLQ y pruebas de hasta 10,000 VU y 600 escrituras reales al 100%."),
        ("Impacto local real:", "Solución lista para digitalizar talleres mecánicos en Huamanga, Ayacucho y el Perú."),
    ], accent=AMBER, body_size=12.5)

    # Caja de cierre / Gracias
    add_rect(s15, 8.58, 3.45, 4.15, 3.35, BG_CARD_ALT, border_color=AMBER, border_pt=1.5, rounded=True)
    add_textbox(s15, 8.78, 3.78, 3.75, 0.55, "¡MUCHAS GRACIAS!", font_size=24, bold=True, color=AMBER, align=PP_ALIGN.CENTER)
    add_textbox(s15, 8.78, 4.42, 3.75, 0.55, "¿Preguntas del Jurado?", font_size=16, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_rect(s15, 9.55, 5.10, 2.20, 0.03, BORDER_SUB)
    add_textbox(s15, 8.78, 5.28, 3.75, 0.40, "https://carfixpro.dev", font_size=13, bold=True, color=CYAN, align=PP_ALIGN.CENTER)
    add_textbox(s15, 8.78, 5.68, 3.75, 0.40, "github.com/Zeth-21/software_taller", font_size=11, color=TEXT_MUTED, align=PP_ALIGN.CENTER)
    add_textbox(s15, 8.78, 6.18, 3.75, 0.36, "Yordi Ajeo Atao Huaman · UNSCH 2026", font_size=10.5, bold=True, color=TEXT_DIM, align=PP_ALIGN.CENTER)

    set_notes(s15,
        "En conclusión, CarFix Pro cumple los 14 criterios de ingeniería de software, integra 105 requisitos, "
        "ciberseguridad activa con Honeypots y rendimiento verificado en producción con costo cero. "
        "Muchas gracias, quedo atento a sus preguntas."
    )

    prs.save(OUTPUT_PATH)
    print(f"PPTX generado exitosamente en: {OUTPUT_PATH} ({len(prs.slides)} diapositivas)")


if __name__ == "__main__":
    build_deck()
