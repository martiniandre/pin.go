# ruff: noqa: E501
from fastapi import APIRouter
from fastapi.responses import HTMLResponse

router = APIRouter(tags=["legal"])

_BASE_STYLE = """
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: #F5F8FB;
    color: #14202E;
    margin: 0;
    padding: 32px 16px;
    line-height: 1.6;
  }
  main {
    max-width: 720px;
    margin: 0 auto;
    background: #FFFFFF;
    border: 1px solid #E1E8F0;
    border-radius: 20px;
    padding: 32px 28px;
  }
  h1 { font-size: 28px; margin: 0 0 8px; color: #0B6BCB; }
  h2 { font-size: 18px; margin: 24px 0 8px; }
  p, li { color: #2D3A4A; font-size: 15px; }
  .meta { color: #556070; font-size: 13px; margin-bottom: 20px; }
  .card {
    background: #E3F0FC;
    border-radius: 12px;
    padding: 14px 16px;
    margin: 16px 0;
    color: #0A4F96;
  }
  a { color: #0B6BCB; }
  nav { margin-top: 28px; padding-top: 16px; border-top: 1px solid #E1E8F0; font-size: 14px; }
  nav a { margin-right: 16px; }
"""


def _render_page(title: str, body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{title} — pin.go</title>
  <style>{_BASE_STYLE}</style>
</head>
<body>
  <main>
    {body_html}
    <nav>
      <a href="/privacy">Política de Privacidade</a>
      <a href="/terms">Termos de Uso</a>
      <a href="/delete-account">Excluir Conta</a>
    </nav>
  </main>
</body>
</html>"""


@router.get("/privacy", response_class=HTMLResponse, include_in_schema=False)
async def privacy_policy() -> HTMLResponse:
    """Public LGPD & Google Play Privacy Policy page."""
    html = _render_page(
        "Política de Privacidade",
        """
        <h1>Política de Privacidade — pin.go</h1>
        <p class="meta">Última atualização: dezembro de 2026 · Versão 1.0</p>
        <p>O aplicativo <strong>pin.go</strong> respeita sua privacidade e trata seus dados pessoais em conformidade com a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018).</p>

        <h2>1. Dados que coletamos</h2>
        <ul>
          <li><strong>Dados de conta:</strong> e-mail, nome de exibição opcional e método de autenticação (Google ou código temporário por e-mail).</li>
          <li><strong>Dados de hidratação e hábito:</strong> registros de ingestão de água/bebidas, meta diária, recipientes configurados, estado e preferências do pet (Pingo).</li>
          <li><strong>Configurações do aplicativo:</strong> fuso horário, idioma preferido, horários de lembretes e cidade aproximada (somente se você optar por lembretes adaptados ao clima; nunca coletamos coordenadas GPS precisas).</li>
        </ul>

        <h2>2. Como usamos seus dados</h2>
        <ul>
          <li>Sincronizar seus registros, sequência de constância e o estado do seu pet entre dispositivos.</li>
          <li>Enviar códigos temporários de acesso por e-mail e lembretes configurados por você.</li>
          <li><strong>Nunca</strong> vendemos seus dados, nunca exibimos anúncios direcionados e nunca compartilhamos seu histórico de hidratação com terceiros para fins publicitários.</li>
        </ul>

        <h2>3. Segurança e armazenamento</h2>
        <p>Todos os dados são transmitidos com criptografia HTTPS/TLS e armazenados em banco de dados protegido. Você pode exportar uma cópia completa dos seus dados em formato JSON gratuitamente a qualquer momento em <strong>Perfil → Exportar meus dados</strong>.</p>

        <h2>4. Exclusão de conta e direitos do titular</h2>
        <p>Você pode solicitar a exclusão da sua conta diretamente no app em <strong>Perfil → Excluir conta</strong> ou seguindo as instruções na página <a href="/delete-account">Exclusão de Conta</a>. Há um prazo de 30 dias para desistir antes da remoção definitiva dos dados.</p>

        <h2>5. Contato</h2>
        <p>Para dúvidas sobre privacidade ou solicitações LGPD, entre em contato pelo e-mail: <a href="mailto:privacidade@pingo.app">privacidade@pingo.app</a>.</p>
        """,
    )
    return HTMLResponse(content=html)


@router.get("/terms", response_class=HTMLResponse, include_in_schema=False)
async def terms_of_use() -> HTMLResponse:
    """Public Terms of Use page."""
    html = _render_page(
        "Termos de Uso",
        """
        <h1>Termos de Uso — pin.go</h1>
        <p class="meta">Última atualização: dezembro de 2026 · Versão 1.0</p>
        <p>Ao criar uma conta ou utilizar o aplicativo <strong>pin.go</strong>, você concorda com estes Termos de Uso.</p>

        <div class="card">
          <strong>Aviso importante de saúde:</strong> O pin.go é um aplicativo de apoio à constância e bem-estar geral. Ele não fornece aconselhamento médico, diagnóstico ou tratamento e não substitui a orientação de profissionais de saúde.
        </div>

        <h2>1. Uso do aplicativo</h2>
        <p>O pin.go ajuda você a criar o hábito de registrar a ingestão de água cuidando de um pet virtual. O aplicativo adota limites de segurança para metas diárias e nunca incentiva o consumo excessivo de líquidos.</p>

        <h2>2. Conta e responsabilidade</h2>
        <p>Você é responsável por manter o acesso ao seu e-mail ou conta Google vinculada. Você pode encerrar sua conta a qualquer momento pelo aplicativo ou pela página <a href="/delete-account">Excluir Conta</a>.</p>

        <h2>3. Disponibilidade e alterações</h2>
        <p>Podemos atualizar funcionalidades e estes termos periodicamente para melhorar a experiência e a segurança do serviço. Alterações relevantes serão comunicadas no aplicativo.</p>

        <h2>4. Contato</h2>
        <p>Dúvidas ou suporte: <a href="mailto:suporte@pingo.app">suporte@pingo.app</a>.</p>
        """,
    )
    return HTMLResponse(content=html)


@router.get("/delete-account", response_class=HTMLResponse, include_in_schema=False)
async def delete_account_info() -> HTMLResponse:
    """Public Account Deletion instructions page required by Google Play Policy."""
    html = _render_page(
        "Exclusão de Conta",
        """
        <h1>Exclusão de Conta — pin.go</h1>
        <p class="meta">Política de exclusão de conta e dados (Google Play &amp; LGPD)</p>
        <p>Você tem controle total sobre sua conta e seus dados no aplicativo <strong>pin.go</strong>.</p>

        <h2>Como excluir sua conta pelo aplicativo (imediato)</h2>
        <ol>
          <li>Abra o aplicativo <strong>pin.go</strong> e faça login na sua conta.</li>
          <li>Acesse a aba <strong>Perfil</strong>.</li>
          <li>Toque em <strong>Excluir conta</strong> e confirme a solicitação.</li>
        </ol>

        <h2>Como solicitar exclusão sem acesso ao aplicativo</h2>
        <p>Caso não tenha mais acesso ao aplicativo instalado, envie um e-mail a partir do endereço cadastrado na conta para <a href="mailto:privacidade@pingo.app?subject=Exclus%C3%A3o%20de%20conta%20pin.go">privacidade@pingo.app</a> com o assunto <strong>"Exclusão de conta pin.go"</strong>. Nossa equipe processará a solicitação em até 7 dias úteis.</p>

        <h2>O que acontece com seus dados</h2>
        <ul>
          <li><strong>Dados removidos definitivamente:</strong> dados cadastrais (e-mail, nome), registros de hidratação, metas, recipientes, histórico do pet, lembretes, tokens de notificação e consentimentos vinculados à conta.</li>
          <li><strong>Prazo de arrependimento:</strong> após a solicitação no aplicativo, a conta fica desativada por <strong>30 dias</strong>. Se você fizer login novamente nesse período, pode cancelar a exclusão; após 30 dias, todos os dados são apagados permanentemente sem possibilidade de recuperação.</li>
        </ul>
        """,
    )
    return HTMLResponse(content=html)
