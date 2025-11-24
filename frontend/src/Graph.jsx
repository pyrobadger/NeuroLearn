import ForceGraph2D from "react-force-graph-2d";

export default function Graph({ cards }) {
  const nodes = cards.map((c) => ({
    id: c.id,
    name: c.question.slice(0, 25) + "...",
    val: Math.max(2, c.recall_prob * 10),
  }));

  const links = nodes
    .slice(1)
    .map((n, i) => ({ source: nodes[i].id, target: n.id }));

  const data = { nodes, links };

  return (
    <div className="w-full h-[500px] mt-6 border rounded-lg bg-white shadow p-2">
      <ForceGraph2D
        graphData={data}
        nodeLabel="name"
        nodeAutoColorBy="id"
        linkDirectionalParticles={2}
        linkDirectionalParticleSpeed={0.005}
      />
    </div>
  );
}
