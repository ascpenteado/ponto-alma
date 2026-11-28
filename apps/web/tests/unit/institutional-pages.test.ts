import { expect, test } from "vitest";
import { sanitizeEditorialHtml } from "../../src/content/institutional-pages";

test("[MIG-07] sanitização preserva estruturas editoriais e remove scripts e atributos ativos", () => {
  const html = sanitizeEditorialHtml(
    '<h2>Sobre a galeria</h2><p>Texto com <strong>ênfase</strong> e <a href="https://example.test/contato" onclick="alert(1)">link</a>.</p><ul><li>Obra selecionada</li></ul><script>alert(1)</script><a href="javascript:alert(1)">bloqueado</a>',
  );

  expect(html).toContain("<h2>Sobre a galeria</h2>");
  expect(html).toContain("<strong>ênfase</strong>");
  expect(html).toContain('<a href="https://example.test/contato">link</a>');
  expect(html).toContain("<ul><li>Obra selecionada</li></ul>");
  expect(html).toContain("bloqueado");
  expect(html).not.toContain("onclick");
  expect(html).not.toContain("javascript:");
  expect(html).not.toContain('href="javascript:');
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("alert(1)");
});
