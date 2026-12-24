"""Deterministic CTI Report Builder (JSON, CSV, and ReportLab PDF)."""

import csv
import io
from datetime import datetime, timezone
from typing import Any, Dict

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_report_csv(summary: Dict[str, Any]) -> str:
    """Export CTI summary and high-priority indicators to CSV."""
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["THREATINTEL CTI Executive Report", f"Generated: {summary['generated_at']}"])
    writer.writerow(["Date Range", f"{summary['start_date']} to {summary['end_date']}"])
    writer.writerow([])
    writer.writerow(["Metric", "Value"])
    kpis = summary["kpis"]
    writer.writerow(["Total Feeds Processed", kpis["total_feeds_processed"]])
    writer.writerow(["Total Indicators Collected", kpis["total_indicators_collected"]])
    writer.writerow(["Total Unique IOCs", kpis["total_unique_iocs"]])
    writer.writerow(["High-Priority Correlated IOCs", kpis["high_priority_indicators"]])
    writer.writerow(["Feed Processing Failures", kpis["feed_processing_failures"]])
    writer.writerow(["Generated Blocklists", kpis["generated_blocklists"]])
    writer.writerow([])
    writer.writerow(["High-Priority & Correlated Indicators"])
    writer.writerow(["IOC Value", "Type", "Category", "Severity", "Risk Score", "Source Count", "Validation Status", "Last Seen"])
    for item in summary["high_priority_iocs"]:
        writer.writerow([
            item["value"],
            item["ioc_type"],
            item["threat_category"],
            item["severity"],
            item["risk_score"],
            item["source_count"],
            item["validation_status"],
            item["last_seen"],
        ])
    return output.getvalue()


def generate_report_pdf(summary: Dict[str, Any]) -> bytes:
    """Render a structured CTI PDF report using ReportLab."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=0.6 * inch,
        rightMargin=0.6 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SOC_Title",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=colors.HexColor("#0A1020"),
        spaceAfter=6,
    )
    sub_style = ParagraphStyle(
        "SOC_Sub",
        parent=styles["Normal"],
        fontSize=9.5,
        textColor=colors.HexColor("#4B5563"),
        spaceAfter=14,
    )
    section_style = ParagraphStyle(
        "SOC_Section",
        parent=styles["Heading2"],
        fontSize=12,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=12,
        spaceAfter=6,
    )

    story = []
    story.append(Paragraph("ThreatIntel SOC — Threat Intelligence Report", title_style))
    story.append(
        Paragraph(
            f"Reporting Window: {summary['start_date']} to {summary['end_date']} | Generated: {summary['generated_at']} | Logic: Deterministic Rule-Based Engine",
            sub_style,
        )
    )

    kpis = summary["kpis"]
    kpi_rows = [
        ["Operational Metric", "Value", "Operational Metric", "Value"],
        ["Total Feeds Processed", str(kpis["total_feeds_processed"]), "High-Priority IOCs", str(kpis["high_priority_indicators"])],
        ["Total Indicators Collected", str(kpis["total_indicators_collected"]), "Feed Processing Failures", str(kpis["feed_processing_failures"])],
        ["Total Unique IOCs", str(kpis["total_unique_iocs"]), "Generated Blocklists", str(kpis["generated_blocklists"])],
    ]
    kpi_table = Table(kpi_rows, colWidths=[2.0 * inch, 1.4 * inch, 2.1 * inch, 1.4 * inch])
    kpi_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0A1020")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#F8FAFC")),
            ("PADDING", (0, 0), (-1, -1), 6),
        ])
    )
    story.append(Paragraph("Executive Summary", section_style))
    story.append(kpi_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph("IOC Type Distribution", section_style))
    dist_rows = [["Indicator Type", "Count"]] + [
        [d["type"], str(d["count"])] for d in summary["ioc_type_distribution"]
    ]
    dist_table = Table(dist_rows, colWidths=[3.45 * inch, 3.45 * inch])
    dist_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111B2D")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8.5),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
            ("PADDING", (0, 0), (-1, -1), 5),
        ])
    )
    story.append(dist_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph("High-Priority Correlated Indicators (Top 20)", section_style))
    ioc_rows = [["Indicator", "Type", "Category", "Severity", "Sources", "Score"]]
    for item in summary["high_priority_iocs"][:20]:
        val = item["value"]
        if len(val) > 42:
            val = val[:39] + "..."
        ioc_rows.append([
            val,
            item["ioc_type"],
            item["threat_category"][:22],
            item["severity"],
            str(item["source_count"]),
            str(item["risk_score"]),
        ])
    ioc_table = Table(ioc_rows, colWidths=[2.35 * inch, 0.75 * inch, 1.45 * inch, 0.85 * inch, 0.75 * inch, 0.75 * inch])
    ioc_table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0A1020")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F5F9")]),
            ("PADDING", (0, 0), (-1, -1), 4),
        ])
    )
    story.append(ioc_table)
    story.append(Spacer(1, 12))
    story.append(
        Paragraph(
            f"Note: High source count increases prioritization weight under deterministic rules; analysts must verify validation status and source attribution before deploying enforcement blocklists. ({datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')})",
            sub_style,
        )
    )

    doc.build(story)
    return buffer.getvalue()
