export const people: Record<string, string> = {
  self: "Myself|मैं|मी|હું",
  partner: "Spouse|जीवनसाथी|जोडीदार|જીવનસાથી",
  parent1: "Parent 1|अभिभावक 1|पालक 1|વાલી 1",
  parent2: "Parent 2|अभिभावक 2|पालक 2|વાલી 2",
  child1: "Child 1|बच्चा 1|मूल 1|બાળક 1",
  child2: "Child 2|बच्चा 2|मूल 2|બાળક 2",
};
export function notices(profile: any) {
  return ["self", ...Object.keys(profile?.members || {}).filter(k => k.startsWith("link:"))]
    .flatMap((member) =>
      (
        (member === "self" ? profile : profile?.members?.[member])?.inbox || []
      ).map((item: any) => ({ ...item, member })),
    )
    .sort((a, b) => b.at - a.at);
}
