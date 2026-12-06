-- seed.sql: os 4 moldes de segmento. Rode uma vez depois das migrações.
insert into segmentos (id, nome, tema, modulos, recursos, itens_modelo) values
('moda', 'Moda', 'moda', '{pedidos}',
 '{"variacoes": true, "estoque": true, "monte_o_look": false}',
 '[{"categoria": "Vestidos", "itens": []}, {"categoria": "Blusas", "itens": []}, {"categoria": "Saias", "itens": []}, {"categoria": "Conjuntos", "itens": []}]'),
('comida', 'Comida', 'comida', '{pedidos}',
 '{"opcoes": true, "observacao_item": true, "troco": true, "tempo_entrega": true}',
 '[{"categoria": "Lanches", "itens": []}, {"categoria": "Porções", "itens": []}, {"categoria": "Bebidas", "itens": []}]'),
('barbearia', 'Barbearia', 'barbearia', '{agendamento}',
 '{"varios_servicos": true, "observacao": true, "domicilio": false}',
 '[{"categoria": "Serviços", "itens": [
    {"nome": "Corte", "preco_centavos": 3500, "duracao_min": 30},
    {"nome": "Barba", "preco_centavos": 2500, "duracao_min": 20},
    {"nome": "Sobrancelha", "preco_centavos": 1000, "duracao_min": 10}]}]'),
('manicure', 'Manicure', 'beleza', '{agendamento}',
 '{"varios_servicos": true, "domicilio": true, "taxa_domicilio_centavos": 1500, "cor_esmalte": true}',
 '[{"categoria": "Serviços", "itens": [
    {"nome": "Mão", "preco_centavos": 2500, "duracao_min": 40},
    {"nome": "Pé", "preco_centavos": 3000, "duracao_min": 50},
    {"nome": "Mão e pé", "preco_centavos": 5000, "duracao_min": 90},
    {"nome": "Esmaltação em gel", "preco_centavos": 6000, "duracao_min": 60}]}]')
on conflict (id) do nothing;
